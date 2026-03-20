package adapters

import "context"

// GrokAdapter reuses the OpenAI SDK pointed at the Grok base URL.
type GrokAdapter struct {
	inner *OpenAIAdapter
}

func NewGrok(cfg ProviderConfig) *GrokAdapter {
	if cfg.BaseURL == "" {
		cfg.BaseURL = "https://api.x.ai/v1"
	}
	inner := NewOpenAI(cfg)
	inner.name = "grok"
	return &GrokAdapter{inner: inner}
}

func (a *GrokAdapter) Name() string  { return "grok" }
func (a *GrokAdapter) Label() string { return a.inner.label }

func (a *GrokAdapter) Stream(ctx context.Context, messages []Message, systemPrompt string, out chan<- TokenUpdate) {
	// Delegate to OpenAI adapter but override the provider name in updates.
	proxy := make(chan TokenUpdate, 64)
	go func() {
		a.inner.Stream(ctx, messages, systemPrompt, proxy)
	}()
	for update := range proxy {
		update.Provider = "grok"
		out <- update
		if update.Done {
			return
		}
	}
}
