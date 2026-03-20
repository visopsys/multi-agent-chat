import { renderMarkdown } from './markdown.js'

// ─── Config ────────────────────────────────────────────────────────────────
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080'
const WS_URL = API_URL.replace(/^http/, 'ws') + '/api/ws'

// ─── State ─────────────────────────────────────────────────────────────────
let activeSessionId = null
let providers = []       // [{ key, label }]
let ws = null
let isGenerating = false

// Accumulator: provider key → raw text so we can re-render markdown
const accumulators = {}

// ─── DOM refs ──────────────────────────────────────────────────────────────
const sessionListEl  = document.getElementById('session-list')
const panelsEl       = document.getElementById('panels-container')
const promptInput    = document.getElementById('prompt-input')
const promptForm     = document.getElementById('prompt-form')
const sendBtn        = document.getElementById('send-btn')
const newChatBtn     = document.getElementById('new-chat-btn')

// ─── Init ──────────────────────────────────────────────────────────────────
async function init() {
  await fetchProviders()
  await fetchSessions()
  connectWebSocket()
  promptInput.addEventListener('input', autoResizeTextarea)
  promptInput.addEventListener('keydown', onTextareaKeydown)
}

async function fetchProviders() {
  try {
    const res = await fetch(`${API_URL}/api/providers`)
    providers = await res.json()
  } catch (e) {
    console.error('Failed to fetch providers', e)
    providers = []
  }
}

async function fetchSessions() {
  try {
    const res = await fetch(`${API_URL}/api/sessions`)
    const sessions = await res.json()
    renderSessionList(sessions)
  } catch (e) {
    console.error('Failed to fetch sessions', e)
  }
}

// ─── WebSocket ─────────────────────────────────────────────────────────────
function connectWebSocket() {
  ws = new WebSocket(WS_URL)

  ws.addEventListener('message', onWsMessage)
  ws.addEventListener('close', () => {
    setTimeout(connectWebSocket, 2000)
  })
  ws.addEventListener('error', (e) => {
    console.error('WebSocket error', e)
  })
}

function onWsMessage(event) {
  const msg = JSON.parse(event.data)

  if (msg.type === 'session') {
    activeSessionId = msg.sessionId
    fetchSessions()
    return
  }

  if (msg.type === 'token') {
    appendToken(msg.provider, msg.text)
    return
  }

  if (msg.type === 'error') {
    showPanelError(msg.provider, msg.text)
    return
  }

  if (msg.type === 'done') {
    finishPanel(msg.provider)
    // Check if all panels done
    const allDone = providers.every(p => {
      const panel = getPanelBody(p.key)
      return panel && !panel.querySelector('.cursor') && !panel.querySelector('.skeleton')
    })
    if (allDone) {
      setGenerating(false)
    }
  }
}

// ─── Sending prompts ────────────────────────────────────────────────────────
promptForm.addEventListener('submit', (e) => {
  e.preventDefault()
  sendPrompt()
})

newChatBtn.addEventListener('click', () => {
  startNewChat()
})

function startNewChat() {
  activeSessionId = null
  clearPanels()
  document.querySelectorAll('.session-item').forEach(el => el.classList.remove('active'))
  promptInput.focus()
}

function sendPrompt() {
  const text = promptInput.value.trim()
  if (!text || isGenerating || ws?.readyState !== WebSocket.OPEN) return

  // If no providers loaded, warn
  if (providers.length === 0) {
    alert('No providers enabled. Edit config.json to enable at least one provider.')
    return
  }

  setGenerating(true)
  promptInput.value = ''
  autoResizeTextarea()

  // Show user bubble + skeleton panels
  addUserBubble(text)
  providers.forEach(p => addProviderPanel(p.key, p.label))

  ws.send(JSON.stringify({ type: 'prompt', sessionId: activeSessionId ?? '', text }))
}

function onTextareaKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    sendPrompt()
  }
}

// ─── Render helpers ─────────────────────────────────────────────────────────
function clearPanels() {
  panelsEl.innerHTML = ''
  Object.keys(accumulators).forEach(k => delete accumulators[k])
}

function addUserBubble(text) {
  const empty = document.getElementById('empty-state')
  if (empty) empty.remove()

  const bubble = document.createElement('div')
  bubble.className = 'user-bubble'
  bubble.textContent = text
  panelsEl.appendChild(bubble)
}

function addProviderPanel(key, label) {
  accumulators[key] = ''

  const panel = document.createElement('div')
  panel.className = `provider-panel panel-${key}`
  panel.id = `panel-${key}`
  panel.innerHTML = `
    <div class="panel-header">
      <span class="provider-dot"></span>
      <span class="panel-label">${escHtml(label)}</span>
      <span class="panel-status streaming" id="status-${key}">Streaming…</span>
    </div>
    <div class="panel-body" id="body-${key}">
      <div class="skeleton">
        <div class="skeleton-line"></div>
        <div class="skeleton-line"></div>
        <div class="skeleton-line"></div>
      </div>
    </div>
  `
  panelsEl.appendChild(panel)
  panelsEl.scrollTop = panelsEl.scrollHeight
}

function getPanelBody(key) {
  return document.getElementById(`body-${key}`)
}

function appendToken(provider, text) {
  const body = getPanelBody(provider)
  if (!body) return

  // Clear skeleton on first token
  const skeleton = body.querySelector('.skeleton')
  if (skeleton) skeleton.remove()

  accumulators[provider] = (accumulators[provider] ?? '') + text

  // Re-render full markdown (with cursor)
  body.innerHTML = renderMarkdown(accumulators[provider]) + '<span class="cursor"></span>'

  // Auto-scroll if near bottom
  const container = panelsEl
  const nearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 120
  if (nearBottom) container.scrollTop = container.scrollHeight
}

function finishPanel(provider) {
  const body = getPanelBody(provider)
  if (!body) return

  // Remove skeleton and cursor
  body.querySelector('.skeleton')?.remove()
  body.querySelector('.cursor')?.remove()

  // Final markdown render (no cursor)
  if (accumulators[provider]) {
    body.innerHTML = renderMarkdown(accumulators[provider])
  }

  const statusEl = document.getElementById(`status-${provider}`)
  if (statusEl) {
    statusEl.textContent = 'Done'
    statusEl.className = 'panel-status'
  }
}

function showPanelError(provider, message) {
  const body = getPanelBody(provider)
  if (!body) return
  body.querySelector('.skeleton')?.remove()
  body.querySelector('.cursor')?.remove()
  body.innerHTML = `<span style="color:#f87171">Error: ${escHtml(message)}</span>`
  const statusEl = document.getElementById(`status-${provider}`)
  if (statusEl) {
    statusEl.textContent = 'Error'
    statusEl.className = 'panel-status error'
  }
}

function setGenerating(val) {
  isGenerating = val
  sendBtn.disabled = val
  promptInput.disabled = val
}

// ─── Session list ──────────────────────────────────────────────────────────
function renderSessionList(sessions) {
  sessionListEl.innerHTML = ''
  if (!sessions || sessions.length === 0) {
    sessionListEl.innerHTML = '<div style="padding:12px;font-size:12px;color:var(--text-dim)">No sessions yet</div>'
    return
  }
  sessions.forEach(s => {
    const item = document.createElement('div')
    item.className = 'session-item' + (s.id === activeSessionId ? ' active' : '')
    item.textContent = s.title || 'Untitled'
    item.title = s.title || 'Untitled'
    item.addEventListener('click', () => loadSession(s.id, item))
    sessionListEl.appendChild(item)
  })
}

async function loadSession(sessionId, itemEl) {
  if (isGenerating) return
  activeSessionId = sessionId

  // Mark active
  document.querySelectorAll('.session-item').forEach(el => el.classList.remove('active'))
  itemEl.classList.add('active')

  try {
    const res = await fetch(`${API_URL}/api/sessions/${sessionId}`)
    const messages = await res.json()
    renderHistory(messages)
  } catch (e) {
    console.error('Failed to load session', e)
  }
}

function renderHistory(messages) {
  clearPanels()

  // Group: user message followed by its assistant replies
  let i = 0
  while (i < messages.length) {
    const userMsg = messages[i]
    if (userMsg.role !== 'user') { i++; continue }

    addUserBubble(userMsg.content)

    // Collect all immediately following assistant messages
    const assistants = []
    let j = i + 1
    while (j < messages.length && messages[j].role === 'assistant') {
      assistants.push(messages[j])
      j++
    }

    // Render a panel per assistant message
    assistants.forEach(a => {
      const label = providers.find(p => p.key === a.provider)?.label ?? a.provider
      addProviderPanel(a.provider, label)
      accumulators[a.provider] = a.content
      const body = getPanelBody(a.provider)
      if (body) {
        body.querySelector('.skeleton')?.remove()
        body.innerHTML = renderMarkdown(a.content)
      }
      const statusEl = document.getElementById(`status-${a.provider}`)
      if (statusEl) {
        statusEl.textContent = ''
        statusEl.className = 'panel-status'
      }
    })

    i = j
  }
}

// ─── Utilities ─────────────────────────────────────────────────────────────
function autoResizeTextarea() {
  promptInput.style.height = 'auto'
  promptInput.style.height = Math.min(promptInput.scrollHeight, 200) + 'px'
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
}

// ─── Start ─────────────────────────────────────────────────────────────────
init()
