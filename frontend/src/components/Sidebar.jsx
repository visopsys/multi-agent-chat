import React from 'react'
import tw from 'twin.macro'
import styled from '@emotion/styled'

const Wrapper = styled.aside(() => [
    tw`w-60 min-w-[240px] flex flex-col overflow-hidden`,
    tw`bg-surface border-r border-white/10`,
])

const Header = styled.div(() => [
    tw`flex items-center justify-between px-3 py-4`,
    tw`border-b border-white/10 gap-2`,
])

const Title = styled.h1(() => [
    tw`text-sm font-bold tracking-wide`,
    tw`whitespace-nowrap overflow-hidden text-ellipsis text-text-main`,
])

const NewChatButton = styled.button(() => [
    tw`shrink-0 w-7 h-7 flex items-center justify-center`,
    tw`border border-white/10 rounded-md bg-surface2 text-text-main`,
    tw`text-lg cursor-pointer leading-none`,
    tw`transition-colors duration-150`,
    tw`hover:(bg-accent border-accent)`,
])

const SessionList = styled.nav(() => [
    tw`flex-1 overflow-y-auto py-2 px-1.5`,
])

const SessionItem = styled.div(({ active }) => [
    tw`py-2 px-2.5 rounded-lg cursor-pointer`,
    tw`text-[13px] text-text-dim`,
    tw`whitespace-nowrap overflow-hidden text-ellipsis`,
    tw`transition-all duration-150`,
    tw`hover:(bg-surface2 text-text-main)`,
    active && tw`bg-accent/15 text-accent`,
])

const EmptyText = styled.div(() => [
    tw`p-3 text-xs text-text-dim`,
])

export default function Sidebar({
    sessions,
    activeSessionId,
    onSelectSession,
    onNewChat,
}) {
    return (
        <Wrapper>
            <Header>
                <Title>Multi-Agent Chat</Title>
                <NewChatButton onClick={onNewChat} title="New Chat">
                    +
                </NewChatButton>
            </Header>
            <SessionList>
                {(!sessions || sessions.length === 0) ? (
                    <EmptyText>No sessions yet</EmptyText>
                ) : (
                    sessions.map((s) => (
                        <SessionItem
                            key={s.id}
                            active={s.id === activeSessionId}
                            title={s.title || 'Untitled'}
                            onClick={() => onSelectSession(s.id)}
                        >
                            {s.title || 'Untitled'}
                        </SessionItem>
                    ))
                )}
            </SessionList>
        </Wrapper>
    )
}
