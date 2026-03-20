package adapters

// LoadProviders reads the config and returns only the enabled adapters in a
// deterministic order: openai, anthropic, gemini, grok.
func LoadProviders(cfg Config) []Provider {
	order := []string{"openai", "anthropic", "gemini", "grok"}
	var providers []Provider
	for _, key := range order {
		pcfg, ok := cfg.Providers[key]
		if !ok || !pcfg.Enabled {
			continue
		}
		switch key {
		case "openai":
			providers = append(providers, NewOpenAI(pcfg))
		case "anthropic":
			providers = append(providers, NewAnthropic(pcfg))
		case "gemini":
			providers = append(providers, NewGemini(pcfg))
		case "grok":
			providers = append(providers, NewGrok(pcfg))
		}
	}
	return providers
}
