package main

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"

	"multi-agent-chat/adapters"
	"multi-agent-chat/db"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool { return true },
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

type wsIncoming struct {
	Type      string `json:"type"`
	SessionID string `json:"sessionId"`
	Text      string `json:"text"`
}

type wsOutgoing struct {
	Type      string `json:"type"`      // "token" | "done" | "error" | "session"
	Provider  string `json:"provider"`  // provider key
	Label     string `json:"label"`     // human label
	Text      string `json:"text"`      // token text or error message
	SessionID string `json:"sessionId"` // echoed back on new session
}

func loadConfig(path string) (adapters.Config, error) {
	f, err := os.Open(path)
	if err != nil {
		return adapters.Config{}, err
	}
	defer f.Close()
	var cfg adapters.Config
	return cfg, json.NewDecoder(f).Decode(&cfg)
}

func main() {
	cfg, err := loadConfig("config.json")
	if err != nil {
		log.Fatalf("failed to load config: %v", err)
	}

	database, err := db.Open("chat_history.db")
	if err != nil {
		log.Fatalf("failed to open database: %v", err)
	}

	providers := adapters.LoadProviders(cfg)
	log.Printf("enabled providers: %d", len(providers))

	// Build label map for quick lookup.
	labelMap := make(map[string]string)
	for _, p := range providers {
		labelMap[p.Name()] = p.Label()
	}

	mux := http.NewServeMux()

	// GET /api/providers — return enabled providers for the frontend to know which panels to show.
	mux.HandleFunc("/api/providers", func(w http.ResponseWriter, r *http.Request) {
		type providerInfo struct {
			Key   string `json:"key"`
			Label string `json:"label"`
		}
		var list []providerInfo
		for _, p := range providers {
			list = append(list, providerInfo{Key: p.Name(), Label: p.Label()})
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(list)
	})

	// GET /api/sessions — list sessions.
	mux.HandleFunc("/api/sessions", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		sessions, err := database.GetSessions()
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		if sessions == nil {
			sessions = []db.Session{}
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(sessions)
	})

	// GET /api/sessions/{id} — get messages for a session.
	mux.HandleFunc("/api/sessions/", func(w http.ResponseWriter, r *http.Request) {
		id := strings.TrimPrefix(r.URL.Path, "/api/sessions/")
		if id == "" {
			http.Error(w, "missing session id", http.StatusBadRequest)
			return
		}
		messages, err := database.GetSessionMessages(id)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		if messages == nil {
			messages = []db.Message{}
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(messages)
	})

	// WebSocket /api/ws
	mux.HandleFunc("/api/ws", func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			log.Printf("ws upgrade error: %v", err)
			return
		}
		defer conn.Close()

		var mu sync.Mutex
		sendJSON := func(msg wsOutgoing) {
			mu.Lock()
			defer mu.Unlock()
			if err := conn.WriteJSON(msg); err != nil {
				log.Printf("ws write error: %v", err)
			}
		}

		for {
			var incoming wsIncoming
			if err := conn.ReadJSON(&incoming); err != nil {
				if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseNormalClosure) {
					log.Printf("ws read error: %v", err)
				}
				return
			}

			if incoming.Type != "prompt" || strings.TrimSpace(incoming.Text) == "" {
				continue
			}

			sessionID := strings.TrimSpace(incoming.SessionID)

			// Create a new session if needed.
			if sessionID == "" {
				sessionID = uuid.New().String()
				title := incoming.Text
				if len(title) > 80 {
					title = title[:80] + "…"
				}
				if _, err := database.CreateSession(sessionID, title); err != nil {
					log.Printf("create session error: %v", err)
					continue
				}
				sendJSON(wsOutgoing{Type: "session", SessionID: sessionID})
			}

			// Save user message.
			if err := database.SaveMessage(db.Message{
				ID:        uuid.New().String(),
				SessionID: sessionID,
				Role:      "user",
				Content:   incoming.Text,
			}); err != nil {
				log.Printf("save user message error: %v", err)
			}

			// Build message history for providers.
			dbMessages, err := database.GetSessionMessages(sessionID)
			if err != nil {
				log.Printf("get messages error: %v", err)
				dbMessages = nil
			}
			history := make([]adapters.Message, 0, len(dbMessages))
			for _, m := range dbMessages {
				history = append(history, adapters.Message{Role: m.Role, Content: m.Content})
			}

			// Fan out to all providers.
			tokenChan := make(chan adapters.TokenUpdate, 256)
			ctx, cancel := context.WithCancel(r.Context())
			_ = cancel

			var wg sync.WaitGroup
			for _, p := range providers {
				wg.Add(1)
				go func(p adapters.Provider) {
					defer wg.Done()
					p.Stream(ctx, history, cfg.SystemPrompt, tokenChan)
				}(p)
			}

			// Close channel when all providers finish.
			go func() {
				wg.Wait()
				close(tokenChan)
			}()

			// Accumulate full responses per provider.
			builders := make(map[string]*strings.Builder)
			for _, p := range providers {
				builders[p.Name()] = &strings.Builder{}
			}

			for update := range tokenChan {
				if update.Err != nil {
					sendJSON(wsOutgoing{
						Type:     "error",
						Provider: update.Provider,
						Label:    labelMap[update.Provider],
						Text:     update.Err.Error(),
					})
					if update.Done {
						sendJSON(wsOutgoing{
							Type:     "done",
							Provider: update.Provider,
							Label:    labelMap[update.Provider],
						})
					}
					continue
				}
				if update.Done {
					sendJSON(wsOutgoing{
						Type:     "done",
						Provider: update.Provider,
						Label:    labelMap[update.Provider],
					})
					// Save completed response.
					if b, ok := builders[update.Provider]; ok && b.Len() > 0 {
						if err := database.SaveMessage(db.Message{
							ID:        uuid.New().String(),
							SessionID: sessionID,
							Role:      "assistant",
							Provider:  update.Provider,
							Content:   b.String(),
						}); err != nil {
							log.Printf("save assistant message error: %v", err)
						}
					}
					continue
				}
				sendJSON(wsOutgoing{
					Type:     "token",
					Provider: update.Provider,
					Label:    labelMap[update.Provider],
					Text:     update.Text,
				})
				if b, ok := builders[update.Provider]; ok {
					b.WriteString(update.Text)
				}
			}
		}
	})

	addr := ":8080"
	log.Printf("server listening on %s", addr)
	if err := http.ListenAndServe(addr, corsMiddleware(mux)); err != nil {
		log.Fatalf("server error: %v", err)
	}
}
