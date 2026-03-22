import { useState, useCallback, useEffect, useRef } from 'react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080'

export default function useChat(wsSend) {
    const [providers, setProviders] = useState([])
    const [sessions, setSessions] = useState([])
    const [activeSessionId, setActiveSessionId] = useState(null)
    const [isGenerating, setIsGenerating] = useState(false)

    // Each exchange = { userText, panels: { [providerKey]: { label, content, status, error } } }
    const [exchanges, setExchanges] = useState([])

    // Accumulators track streaming text — kept outside React state for perf
    const accumulatorsRef = useRef({})

    // ── Fetch providers ──
    useEffect(() => {
        fetch(`${API_URL}/api/providers`)
            .then((r) => r.json())
            .then(setProviders)
            .catch((e) => console.error('Failed to fetch providers', e))
    }, [])

    // ── Fetch sessions ──
    const refreshSessions = useCallback(() => {
        fetch(`${API_URL}/api/sessions`)
            .then((r) => r.json())
            .then(setSessions)
            .catch((e) => console.error('Failed to fetch sessions', e))
    }, [])

    useEffect(() => {
        refreshSessions()
    }, [refreshSessions])

    // ── Handle WS messages ──
    const handleMessage = useCallback(
        (msg) => {
            if (msg.type === 'session') {
                setActiveSessionId(msg.sessionId)
                refreshSessions()
                return
            }

            if (msg.type === 'token') {
                const key = msg.provider
                accumulatorsRef.current[key] =
                    (accumulatorsRef.current[key] ?? '') + msg.text

                setExchanges((prev) => {
                    const updated = [...prev]
                    const last = { ...updated[updated.length - 1] }
                    last.panels = { ...last.panels }
                    last.panels[key] = {
                        ...last.panels[key],
                        content: accumulatorsRef.current[key],
                        status: 'streaming',
                    }
                    updated[updated.length - 1] = last
                    return updated
                })
                return
            }

            if (msg.type === 'error') {
                setExchanges((prev) => {
                    const updated = [...prev]
                    const last = { ...updated[updated.length - 1] }
                    last.panels = { ...last.panels }
                    last.panels[msg.provider] = {
                        ...last.panels[msg.provider],
                        status: 'error',
                        error: msg.text,
                    }
                    updated[updated.length - 1] = last
                    return updated
                })
                return
            }

            if (msg.type === 'done') {
                setExchanges((prev) => {
                    const updated = [...prev]
                    const last = { ...updated[updated.length - 1] }
                    last.panels = { ...last.panels }
                    last.panels[msg.provider] = {
                        ...last.panels[msg.provider],
                        status: 'done',
                    }
                    updated[updated.length - 1] = last

                    // Check if all panels are done
                    const allDone = Object.values(last.panels).every(
                        (p) => p.status === 'done' || p.status === 'error'
                    )
                    if (allDone) {
                        setIsGenerating(false)
                    }

                    return updated
                })
                return
            }
        },
        [refreshSessions]
    )

    // ── Send prompt ──
    const sendPrompt = useCallback(
        (text) => {
            if (!text.trim() || isGenerating || providers.length === 0) return false

            // Reset accumulators
            accumulatorsRef.current = {}

            // Create new exchange
            const panels = {}
            for (const p of providers) {
                panels[p.key] = {
                    label: p.label,
                    content: '',
                    status: 'loading',
                    error: null,
                }
            }

            setExchanges((prev) => [...prev, { userText: text, panels }])
            setIsGenerating(true)

            const sent = wsSend({
                type: 'prompt',
                sessionId: activeSessionId ?? '',
                text,
            })

            return sent
        },
        [isGenerating, providers, activeSessionId, wsSend]
    )

    // ── Load session ──
    const loadSession = useCallback(
        async (sessionId) => {
            if (isGenerating) return
            setActiveSessionId(sessionId)

            try {
                const res = await fetch(`${API_URL}/api/sessions/${sessionId}`)
                const messages = await res.json()

                // Parse messages into exchanges
                const newExchanges = []
                let i = 0
                while (i < messages.length) {
                    const userMsg = messages[i]
                    if (userMsg.role !== 'user') {
                        i++
                        continue
                    }

                    const panels = {}
                    let j = i + 1
                    while (j < messages.length && messages[j].role === 'assistant') {
                        const a = messages[j]
                        const label =
                            providers.find((p) => p.key === a.provider)?.label ?? a.provider
                        panels[a.provider] = {
                            label,
                            content: a.content,
                            status: 'done',
                            error: null,
                        }
                        j++
                    }

                    newExchanges.push({ userText: userMsg.content, panels })
                    i = j
                }

                setExchanges(newExchanges)
            } catch (e) {
                console.error('Failed to load session', e)
            }
        },
        [isGenerating, providers]
    )

    // ── New chat ──
    const startNewChat = useCallback(() => {
        setActiveSessionId(null)
        setExchanges([])
        accumulatorsRef.current = {}
    }, [])

    return {
        providers,
        sessions,
        activeSessionId,
        isGenerating,
        exchanges,
        handleMessage,
        sendPrompt,
        loadSession,
        startNewChat,
    }
}
