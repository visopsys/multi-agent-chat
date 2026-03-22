import { useEffect, useRef, useCallback, useState } from 'react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080'
const WS_URL = API_URL.replace(/^http/, 'ws') + '/api/ws'

export default function useWebSocket(onMessage) {
    const wsRef = useRef(null)
    const onMessageRef = useRef(onMessage)
    const [isConnected, setIsConnected] = useState(false)

    // Keep ref fresh so reconnect doesn't capture stale handler
    useEffect(() => {
        onMessageRef.current = onMessage
    }, [onMessage])

    useEffect(() => {
        let cancelled = false
        let reconnectTimer = null

        function connect() {
            if (cancelled) return
            const ws = new WebSocket(WS_URL)
            wsRef.current = ws

            ws.addEventListener('open', () => setIsConnected(true))

            ws.addEventListener('message', (event) => {
                const msg = JSON.parse(event.data)
                onMessageRef.current?.(msg)
            })

            ws.addEventListener('close', () => {
                setIsConnected(false)
                if (!cancelled) {
                    reconnectTimer = setTimeout(connect, 2000)
                }
            })

            ws.addEventListener('error', (e) => {
                console.error('WebSocket error', e)
            })
        }

        connect()

        return () => {
            cancelled = true
            clearTimeout(reconnectTimer)
            wsRef.current?.close()
        }
    }, [])

    const send = useCallback((data) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify(data))
            return true
        }
        return false
    }, [])

    return { send, isConnected }
}
