# Multi-Agent Chat App — Implementation Plan

A web application that sends a single user prompt to multiple LLM providers (OpenAI, Anthropic, Gemini, Grok) in parallel and displays each response in its own panel. LLM credentials and model settings are driven by a user-editable config file.

---

## Architecture Overview

```mermaid
graph TD
    A[Browser UI] -->|prompt + WebSocket| B[Go Backend]
    A -->|Fetch/Save History via REST| B
    B <-->|Read/Write| DB[(SQLite Database)]
    B -->|parallel calls| C[OpenAI Adapter]
    B -->|parallel calls| D[Anthropic Adapter]
    B -->|parallel calls| E[Gemini Adapter]
    B -->|parallel calls| F[Grok Adapter]
    C --> G[OpenAI API]
    D --> H[Anthropic API]
    E --> I[Gemini API]
    F --> J[Grok API]
    B -->|streamed tokens via WebSocket| A
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Vite + vanilla HTML/CSS/JS |
| Backend | Go (net/http) + `github.com/gorilla/websocket` |
| Database | SQLite (`github.com/mattn/go-sqlite3`) |
| LLM SDKs | `github.com/sashabaranov/go-openai`, standard HTTP for Anthropic/Gemini/Grok (or appropriate Go SDKs) |
| Config | `config.json` at project root |

> [!WARNING]
> Programmatic access requires explicit Developer API Keys from each provider's developer console (e.g., console.anthropic.com, platform.openai.com). You **cannot** use personal login credentials (like a claude.ai or chatgpt.com email/password) to authenticate these requests or stream AI responses.

---

## Proposed Changes

### 1. Project Scaffold

#### [NEW] [go.mod](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/go.mod)
- Define module, e.g., `multi-agent-chat`
- **Dependencies**: `github.com/gorilla/websocket`, `github.com/sashabaranov/go-openai`, `github.com/mattn/go-sqlite3`

#### [NEW] [package.json](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/package.json)
- **Dev-dependencies**: `vite`
- **Scripts**: `build` (vite build), `dev` (runs Vite dev server)

#### [NEW] [config.json](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/config.json)
User-editable configuration. Shape:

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
    },
    "gemini": {
      "enabled": true,
      "apiKey": "AIza...",
      "model": "gemini-2.5-pro",
      "label": "Gemini 2.5 Pro"
    },
    "grok": {
      "enabled": false,
      "apiKey": "xai-...",
      "model": "grok-3",
      "baseUrl": "https://api.x.ai/v1",
      "label": "Grok-3"
    }
  },
  "systemPrompt": "You are a helpful assistant."
}
```

> [!TIP]
> Users toggle providers on/off with the `enabled` flag. Missing or `enabled: false` providers are skipped.

---

### 2. Database Schema (SQLite)

The app will persist chat sessions locally in a SQLite database `chat_history.db`.

```sql
CREATE TABLE sessions (
    id TEXT PRIMARY KEY,       -- UUID for the session
    title TEXT,                -- Auto-generated from the first prompt
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE messages (
    id TEXT PRIMARY KEY,       -- UUID for the message
    session_id TEXT,           -- Foreign key to sessions
    role TEXT,                 -- "user" or "assistant"
    provider TEXT,             -- NULL for user, e.g., "openai", "anthropic" for assistant
    content TEXT,              -- The prompt or the generated response
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(session_id) REFERENCES sessions(id) ON DELETE CASCADE
);
```

---

### 3. Backend — LLM Adapters

Each adapter implements an interface (e.g., `type Provider interface { Stream(ctx context.Context, prompt string, systemPrompt string, out chan<- TokenUpdate) error }`).

#### [NEW] [adapters/adapters.go](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/adapters/adapters.go)
- Defines the `Provider` interface and types for JSON configuration.
- Shared structs for websocket messages.

#### [NEW] [adapters/openai.go](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/adapters/openai.go)
- Uses `github.com/sashabaranov/go-openai` SDK with streaming.

#### [NEW] [adapters/anthropic.go](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/adapters/anthropic.go)
- Implements Anthropic's Messages API (streaming) using standard `net/http` and SSE parsing, or an available Go SDK.

#### [NEW] [adapters/gemini.go](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/adapters/gemini.go)
- Implements Gemini API streaming using `net/http` and JSON decoding.

#### [NEW] [adapters/grok.go](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/adapters/grok.go)
- Uses `github.com/sashabaranov/go-openai` pointing to the `https://api.x.ai/v1` base URL.

#### [NEW] [adapters/factory.go](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/adapters/factory.go)
- Factory: parses `config.json`, instantiates only `enabled` adapters.

---

### 4. Backend — Server, Database & API

#### [NEW] [db/db.go](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/db/db.go)
- Initializes SQLite connection and runs creates tables if they don't exist.
- Methods for: `CreateSession`, `SaveMessage`, `GetSessions`, `GetSessionMessages`.

#### [NEW] [main.go](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/main.go)
- Reads `config.json` and initializes `db`.
- Serves static files from `dist/`.
- **REST Endpoints**:
  - `GET /api/sessions` — Returns a list of past sessions ordered by date.
  - `GET /api/sessions/{id}` — Returns all messages (prompts + provider replies) for a specific session.
- **WebSocket Endpoint**: `/api/ws`
- **On new WS message** `{ "type": "prompt", "sessionId": "...", "text": "..." }`:
  1. If `sessionId` is empty, creates a new session in DB.
  2. Saves the user prompt to DB.
  3. Creates a channel `tokenChan` and spawns a Goroutine for each enabled adapter.
  4. Central Goroutine streams tokens to the client. Keep a `strings.Builder` for each provider to accumulate the full response.
  5. When an adapter finishes, saves its completed response to the `messages` table in DB.
  6. Sends `{ "type": "done", "provider": "..." }`.

---

### 5. Frontend — UI

#### [NEW] [index.html](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/index.html)
- Vite entry point
- Layout: 
  - **Left Sidebar**: List of past chat sessions (clickable to load history).
  - **Main Area**: Prompt input bar at bottom, response panels above.
- Links `main.js` and `style.css`

#### [NEW] [src/style.css](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/src/style.css)
- Dark theme with glassmorphism panels
- Sidebar layout using Flexbox/Grid.
- CSS Grid for responsive multi-panel layout (auto-fit columns, min 360px).
- Smooth typing animation / skeleton loaders while streaming
- Provider-specific accent colors (green for OpenAI, orange for Anthropic, blue for Gemini, etc.)

#### [NEW] [src/main.js](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/src/main.js)
- Fetches `/api/sessions` on load to populate the sidebar.
- Fetches `/api/providers` to learn which panels to render for a new chat.
- **REST Client**: Can fetch `/api/sessions/{id}` to load and render historical chats without websockets.
- **WebSocket Client**: For real-time generation.
- On submit: sends `{ type: "prompt", sessionId, text }`.
- On incoming `token`: appends to the correct panel (renders Markdown).
- Maintains state of the active `sessionId`.

#### [NEW] [src/markdown.js](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/src/markdown.js)
- Lightweight Markdown-to-HTML renderer (or we use `marked` as a dependency)
- Handles code blocks, bold, italic, lists

---

### 6. Dev Tooling

#### [NEW] [vite.config.js](file:///Users/billy/Desktop/code/bentos/multi-agent-chat/vite.config.js)
- Proxy `/api` and WebSocket to the backend Go dev server (which will run on port 8080)
- Dev server on port 5173

---

## Data Flow

```mermaid
sequenceDiagram
    participant User
    participant Browser
    participant Server
    participant OpenAI
    participant Anthropic
    participant Gemini

    User->>Browser: Types prompt & hits Send
    Browser->>Server: WS: { type: "prompt", text }
    par Parallel LLM calls
        Server->>OpenAI: stream(prompt)
        Server->>Anthropic: stream(prompt)
        Server->>Gemini: stream(prompt)
    end
    loop Token streaming
        OpenAI-->>Server: token
        Server-->>Browser: { provider: "openai", text: token }
        Anthropic-->>Server: token
        Server-->>Browser: { provider: "anthropic", text: token }
        Gemini-->>Server: token
        Server-->>Browser: { provider: "gemini", text: token }
    end
    Server-->>Browser: { type: "done", provider: "openai" }
    Server-->>Browser: { type: "done", provider: "anthropic" }
    Server-->>Browser: { type: "done", provider: "gemini" }
    Browser->>User: All panels complete
```

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **WebSocket over SSE** | Need to multiplex multiple provider streams over a single connection; WS makes bi-directional comms simpler |
| **Config file over env vars** | User explicitly asked for a config file; easier to toggle providers and change models |
| **Streaming responses** | Tokens appear in real-time, giving a much better UX than waiting for full responses |
| **Grok via OpenAI SDK** | Grok's API is OpenAI-compatible, so we reuse the same SDK with a different `baseUrl` |
| **Vanilla JS + Vite** | Keeps the stack simple, no framework overhead; Vite gives fast HMR |

---

## Verification Plan

### Automated Tests
- None initially — this is primarily a UI + integration app. We will verify by running the app.

### Manual Verification
1. **`go run main.go`** — start the Go backend on port 8080
2. In a separate terminal, **`npm install`** and **`npm run dev`** to start Vite on port 5173
3. Open `http://localhost:5173` in browser
3. Verify the UI loads with a prompt input bar and empty panel area
4. Enter a prompt and press Send
5. Confirm that panels appear for each enabled provider and tokens stream in real-time
6. Disable a provider in `config.json`, restart, confirm that provider's panel no longer appears
7. Use an invalid API key for one provider, confirm an error state is shown in that panel only (others still work)

> [!IMPORTANT]
> You will need valid API keys for at least one provider to fully test. I can help you set up the `config.json` once we start building.
