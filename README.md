# Multi-Agent Chat

A web app that sends a single prompt to multiple LLM providers (OpenAI, Anthropic, Gemini, Grok) in parallel and streams each response into its own panel. Chat sessions are persisted in a local SQLite database.

![Multi-Agent Chat UI](https://img.shields.io/badge/Go-Backend-00ADD8?logo=go) ![React Frontend](https://img.shields.io/badge/React-Frontend-61DAFB?logo=react)

## Architecture

```
┌──────────────┐       WebSocket        ┌──────────────────┐
│              │◄──────────────────────►│   Go Backend     │
│   React UI   │       REST API         │   (net/http)     │
│   (Vite)     │◄──────────────────────►│                  │
│   :5173      │                        │   :8080          │
└──────────────┘                        └──────┬───────────┘
                                               │  parallel
                                    ┌──────────┼──────────┐
                                    ▼          ▼          ▼
                                 OpenAI   Anthropic   Gemini   Grok
```

| Layer    | Stack                                              |
|----------|----------------------------------------------------|
| Frontend | React, twin.macro, @emotion/styled, Tailwind CSS   |
| Backend  | Go, gorilla/websocket, sashabaranov/go-openai       |
| Database | SQLite (chat sessions & message history)            |
| Config   | `backend/config.json`                              |

## Quick Start

### Prerequisites

- **Go** ≥ 1.21
- **Node.js** ≥ 18
- API keys for at least one LLM provider

### 1. Configure API Keys

```bash
cd backend
cp config.example.json config.json
```

Edit `config.json` — add your API keys and set `"enabled": true` for the providers you want:

```json
{
  "providers": {
    "openai": {
      "enabled": true,
      "apiKey": "sk-...",
      "model": "gpt-4o",
      "label": "GPT-4o"
    },
    "anthropic": {
      "enabled": true,
      "apiKey": "sk-ant-...",
      "model": "claude-sonnet-4-20250514",
      "label": "Claude Sonnet"
    }
  },
  "systemPrompt": "You are a helpful assistant."
}
```

### 2. Install & Run

**Option A — Use the start script (recommended):**

```bash
# Install frontend dependencies first
cd frontend && npm install && cd ..

# Start both backend and frontend
./start.sh
```

**Option B — Run separately:**

```bash
# Terminal 1: Backend
cd backend
go run main.go

# Terminal 2: Frontend
cd frontend
npm install
npm run dev
```

### 3. Open the App

Navigate to **http://localhost:5173**

## Project Structure

```
multi-agent-chat/
├── start.sh                 # Starts both backend & frontend
├── backend/
│   ├── main.go              # HTTP server, WebSocket handler, REST API
│   ├── config.json          # Your API keys (gitignored)
│   ├── config.example.json  # Template config
│   ├── adapters/            # LLM provider adapters
│   │   ├── adapters.go      # Provider interface & types
│   │   ├── openai.go        # OpenAI streaming
│   │   ├── anthropic.go     # Anthropic streaming (SSE)
│   │   ├── gemini.go        # Gemini streaming
│   │   ├── grok.go          # Grok (OpenAI-compatible)
│   │   └── factory.go       # Provider factory
│   └── db/
│       └── db.go            # SQLite session & message storage
├── frontend/
│   ├── src/
│   │   ├── main.jsx         # React entry point
│   │   ├── App.jsx          # Root component
│   │   ├── components/      # Sidebar, PanelsContainer, ProviderPanel, etc.
│   │   ├── hooks/           # useWebSocket, useChat
│   │   └── styles/          # GlobalStyles (Emotion + twin.macro)
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── package.json
└── plan.md                  # Architecture & implementation plan
```

## Supported Providers

| Provider  | SDK / Method                       | Streaming |
|-----------|------------------------------------|-----------|
| OpenAI    | `go-openai` SDK                    | ✅        |
| Anthropic | HTTP + SSE parsing                 | ✅        |
| Gemini    | HTTP + JSON stream                 | ✅        |
| Grok      | `go-openai` SDK (custom base URL)  | ✅        |

## Features

- 🔄 **Parallel streaming** — All providers respond simultaneously
- 💬 **Chat history** — Sessions are saved to SQLite and displayed in the sidebar
- 🎨 **Dark theme** — Glassmorphism panels with provider-specific accent colours
- ⚡ **Real-time tokens** — Responses stream in token-by-token via WebSocket
- 🔌 **Pluggable providers** — Enable/disable providers via `config.json`

## License

MIT
