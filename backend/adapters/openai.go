package adapters

import (
	"context"
	"errors"
	"io"

	openai "github.com/sashabaranov/go-openai"
)

type OpenAIAdapter struct {
	client *openai.Client
	model  string
	name   string
	label  string
}

func NewOpenAI(cfg ProviderConfig) *OpenAIAdapter {
	clientCfg := openai.DefaultConfig(cfg.APIKey)
	if cfg.BaseURL != "" {
		clientCfg.BaseURL = cfg.BaseURL
	}
	return &OpenAIAdapter{
		client: openai.NewClientWithConfig(clientCfg),
		model:  cfg.Model,
		name:   "openai",
		label:  cfg.Label,
	}
}

func (a *OpenAIAdapter) Name() string  { return a.name }
func (a *OpenAIAdapter) Label() string { return a.label }

func (a *OpenAIAdapter) Stream(ctx context.Context, messages []Message, systemPrompt string, out chan<- TokenUpdate) {
	apiMessages := []openai.ChatCompletionMessage{
		{Role: openai.ChatMessageRoleSystem, Content: systemPrompt},
	}
	for _, m := range messages {
		role := openai.ChatMessageRoleUser
		if m.Role == "assistant" {
			role = openai.ChatMessageRoleAssistant
		}
		apiMessages = append(apiMessages, openai.ChatCompletionMessage{
			Role:    role,
			Content: m.Content,
		})
	}

	req := openai.ChatCompletionRequest{
		Model:    a.model,
		Messages: apiMessages,
		Stream:   true,
	}

	stream, err := a.client.CreateChatCompletionStream(ctx, req)
	if err != nil {
		out <- TokenUpdate{Provider: a.name, Err: err, Done: true}
		return
	}
	defer stream.Close()

	for {
		resp, err := stream.Recv()
		if errors.Is(err, io.EOF) {
			out <- TokenUpdate{Provider: a.name, Done: true}
			return
		}
		if err != nil {
			out <- TokenUpdate{Provider: a.name, Err: err, Done: true}
			return
		}
		if len(resp.Choices) > 0 {
			text := resp.Choices[0].Delta.Content
			if text != "" {
				out <- TokenUpdate{Provider: a.name, Text: text}
			}
		}
	}
}
