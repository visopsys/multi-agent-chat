package adapters

import "context"

// TokenUpdate is sent over the token channel for each streaming chunk.
type TokenUpdate struct {
	Provider string
	Text     string
	Err      error
	Done     bool
}

// Provider is implemented by each LLM adapter.
type Provider interface {
	// Name returns the provider identifier (e.g., "openai").
	Name() string
	// Label returns the human-readable label from config.
	Label() string
	// Stream sends the prompt to the LLM and pushes TokenUpdates into out.
	// It closes its contribution by sending a Done=true update when finished.
	Stream(ctx context.Context, messages []Message, systemPrompt string, out chan<- TokenUpdate)
}

// Message is a chat history entry passed to a provider.
type Message struct {
	Role    string // "user" or "assistant"
	Content string
}

// ProviderConfig holds the user-supplied configuration for one provider.
type ProviderConfig struct {
	Enabled bool   `json:"enabled"`
	APIKey  string `json:"apiKey"`
	Model   string `json:"model"`
	Label   string `json:"label"`
	BaseURL string `json:"baseUrl"` // optional, used by Grok
}

// Config is the top-level shape of config.json.
type Config struct {
	Providers    map[string]ProviderConfig `json:"providers"`
	SystemPrompt string                    `json:"systemPrompt"`
}
