import React from 'react'
import tw from 'twin.macro'
import styled from '@emotion/styled'
import useWebSocket from './hooks/useWebSocket'
import useChat from './hooks/useChat'
import Sidebar from './components/Sidebar'
import PanelsContainer from './components/PanelsContainer'
import PromptInput from './components/PromptInput'

const Shell = styled.div(() => [tw`flex h-[100dvh] overflow-hidden`])

const Main = styled.main(() => [tw`flex-1 flex flex-col overflow-hidden`])

export default function App() {
    const { send, isConnected } = useWebSocket((msg) => handleMessage(msg))

    const {
        providers,
        sessions,
        activeSessionId,
        isGenerating,
        exchanges,
        handleMessage,
        sendPrompt,
        loadSession,
        startNewChat,
    } = useChat(send)

    const onSend = (text) => {
        sendPrompt(text)
    }

    return (
        <Shell>
            <Sidebar
                sessions={sessions}
                activeSessionId={activeSessionId}
                onSelectSession={loadSession}
                onNewChat={startNewChat}
            />
            <Main>
                <PanelsContainer exchanges={exchanges} providers={providers} />
                <PromptInput
                    onSend={onSend}
                    disabled={isGenerating || !isConnected}
                />
            </Main>
        </Shell>
    )
}
