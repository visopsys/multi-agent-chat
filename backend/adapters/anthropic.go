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

type AnthropicAdapter struct {
	apiKey string
	model  string
	label  string
}

func NewAnthropic(cfg ProviderConfig) *AnthropicAdapter {
	return &AnthropicAdapter{
		apiKey: cfg.APIKey,
		model:  cfg.Model,
		label:  cfg.Label,
	}
}

func (a *AnthropicAdapter) Name() string  { return "anthropic" }
func (a *AnthropicAdapter) Label() string { return a.label }

func (a *AnthropicAdapter) Stream(ctx context.Context, messages []Message, systemPrompt string, out chan<- TokenUpdate) {
	type anthropicMessage struct {
		Role    string `json:"role"`
		Content string `json:"content"`
	}
	apiMessages := make([]anthropicMessage, 0, len(messages))
	for _, m := range messages {
		apiMessages = append(apiMessages, anthropicMessage{
			Role:    m.Role,
			Content: m.Content,
		})
	}

	body := map[string]any{
		"model":      a.model,
		"max_tokens": 8192,
		"system":     systemPrompt,
		"messages":   apiMessages,
		"stream":     true,
	}
	bodyBytes, err := json.Marshal(body)
	if err != nil {
		out <- TokenUpdate{Provider: "anthropic", Err: err, Done: true}
		return
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost,
		"https://api.anthropic.com/v1/messages", bytes.NewReader(bodyBytes))
	if err != nil {
		out <- TokenUpdate{Provider: "anthropic", Err: err, Done: true}
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-api-key", a.apiKey)
	req.Header.Set("anthropic-version", "2023-06-01")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		out <- TokenUpdate{Provider: "anthropic", Err: err, Done: true}
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		out <- TokenUpdate{Provider: "anthropic", Err: fmt.Errorf("anthropic: HTTP %d", resp.StatusCode), Done: true}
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
			Type  string `json:"type"`
			Delta struct {
				Type string `json:"type"`
				Text string `json:"text"`
			} `json:"delta"`
		}
		if err := json.Unmarshal([]byte(data), &event); err != nil {
			continue
		}
		if event.Type == "content_block_delta" && event.Delta.Type == "text_delta" && event.Delta.Text != "" {
			out <- TokenUpdate{Provider: "anthropic", Text: event.Delta.Text}
		}
	}

	if err := scanner.Err(); err != nil {
		out <- TokenUpdate{Provider: "anthropic", Err: err, Done: true}
		return
	}
	out <- TokenUpdate{Provider: "anthropic", Done: true}
}
