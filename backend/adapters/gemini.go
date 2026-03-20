package adapters

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
)

type GeminiAdapter struct {
	apiKey string
	model  string
	label  string
}

func NewGemini(cfg ProviderConfig) *GeminiAdapter {
	return &GeminiAdapter{
		apiKey: cfg.APIKey,
		model:  cfg.Model,
		label:  cfg.Label,
	}
}

func (a *GeminiAdapter) Name() string  { return "gemini" }
func (a *GeminiAdapter) Label() string { return a.label }

func (a *GeminiAdapter) Stream(ctx context.Context, messages []Message, systemPrompt string, out chan<- TokenUpdate) {
	type part struct {
		Text string `json:"text"`
	}
	type content struct {
		Role  string `json:"role"`
		Parts []part `json:"parts"`
	}

	contents := make([]content, 0, len(messages))
	for _, m := range messages {
		role := m.Role
		if role == "assistant" {
			role = "model"
		}
		contents = append(contents, content{
			Role:  role,
			Parts: []part{{Text: m.Content}},
		})
	}

	body := map[string]any{
		"system_instruction": map[string]any{
			"parts": []part{{Text: systemPrompt}},
		},
		"contents": contents,
	}
	bodyBytes, err := json.Marshal(body)
	if err != nil {
		out <- TokenUpdate{Provider: "gemini", Err: err, Done: true}
		return
	}

	url := fmt.Sprintf(
		"https://generativelanguage.googleapis.com/v1beta/models/%s:streamGenerateContent?alt=sse&key=%s",
		a.model, a.apiKey,
	)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(bodyBytes))
	if err != nil {
		out <- TokenUpdate{Provider: "gemini", Err: err, Done: true}
		return
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		out <- TokenUpdate{Provider: "gemini", Err: err, Done: true}
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		out <- TokenUpdate{Provider: "gemini", Err: fmt.Errorf("gemini: HTTP %d", resp.StatusCode), Done: true}
		return
	}

	scanner := bufio.NewScanner(resp.Body)
	for scanner.Scan() {
		line := scanner.Text()
		if !strings.HasPrefix(line, "data: ") {
			continue
		}
		data := strings.TrimPrefix(line, "data: ")
		if data == "[DONE]" {
			break
		}

		var event struct {
			Candidates []struct {
				Content struct {
					Parts []struct {
						Text string `json:"text"`
					} `json:"parts"`
				} `json:"content"`
			} `json:"candidates"`
		}
		if err := json.Unmarshal([]byte(data), &event); err != nil {
			continue
		}
		for _, candidate := range event.Candidates {
			for _, part := range candidate.Content.Parts {
				if part.Text != "" {
					out <- TokenUpdate{Provider: "gemini", Text: part.Text}
				}
			}
		}
	}

	if err := scanner.Err(); err != nil {
		out <- TokenUpdate{Provider: "gemini", Err: err, Done: true}
		return
	}
	out <- TokenUpdate{Provider: "gemini", Done: true}
}
