import React, { useMemo } from 'react'
import tw, { css } from 'twin.macro'
import styled from '@emotion/styled'
import { renderMarkdown } from '../markdown.js'

// ── Provider colour map ──
const providerColors = {
    openai: '#10a37f',
    anthropic: '#d97706',
    gemini: '#4285f4',
    grok: '#a855f7',
}

const Panel = styled.div(({ providerKey }) => [
    tw`bg-surface border border-white/10 rounded-panel`,
    tw`flex flex-col overflow-hidden`,
    tw`transition-colors duration-200`,
    tw`hover:border-white/15`,
    `backdrop-filter: blur(12px);`,
    providerKey &&
    css`
      border-top: 2px solid ${providerColors[providerKey] || '#6c8ef7'};
    `,
])

const Header = styled.div(() => [
    tw`flex items-center gap-2 py-2.5 px-3.5`,
    tw`border-b border-white/10`,
    tw`text-xs font-semibold tracking-wider uppercase`,
])

const Dot = styled.span(({ providerKey }) => [
    tw`w-2 h-2 rounded-full shrink-0`,
    css`
    background: ${providerColors[providerKey] || '#6c8ef7'};
  `,
])

const Label = styled.span(() => [tw`text-text-dim`])

const Status = styled.span(({ status }) => [
    tw`ml-auto text-[10px] font-normal normal-case tracking-normal text-text-dim`,
    status === 'streaming' && tw`text-green-400`,
    status === 'error' && tw`text-red-400`,
])

const Body = styled.div(() => [
    tw`py-3.5 px-[18px] text-sm leading-[1.7]`,
    tw`min-h-[120px]`,

    // Markdown styles
    css`
    p { margin: 0 0 0.75em; }
    p:last-child { margin-bottom: 0; }
    h1, h2, h3 { margin: 1em 0 0.4em; font-weight: 600; }
    ul, ol { padding-left: 1.4em; margin: 0.4em 0; }
    li { margin: 0.2em 0; }
    code {
      background: #1c2030;
      padding: 1px 5px;
      border-radius: 4px;
      font-family: 'Menlo', 'Monaco', monospace;
      font-size: 12px;
    }
    pre {
      background: #1c2030;
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 8px;
      padding: 12px 14px;
      overflow-x: auto;
      margin: 0.6em 0;
    }
    pre code { background: none; padding: 0; font-size: 13px; }
    blockquote {
      border-left: 3px solid rgba(255,255,255,0.08);
      padding-left: 12px;
      color: #8899aa;
      margin: 0.6em 0;
    }
    a { color: #6c8ef7; text-decoration: underline; }
    table { border-collapse: collapse; width: 100%; margin: 0.6em 0; font-size: 13px; }
    th, td { border: 1px solid rgba(255,255,255,0.08); padding: 6px 10px; text-align: left; }
    th { background: #1c2030; }
  `,
])

const Cursor = styled.span(() => [
    tw`inline-block w-0.5 h-[1em] ml-0.5`,
    tw`align-text-bottom`,
    css`
    background: #8899aa;
    animation: blink 1s step-end infinite;
  `,
])

// ── Skeleton ──
const SkeletonWrapper = styled.div(() => [tw`flex flex-col gap-2 py-1`])

const SkeletonLine = styled.div(({ width }) => [
    tw`h-3.5 rounded`,
    css`
    width: ${width};
    background: linear-gradient(
      90deg,
      #1c2030 25%,
      #151820 50%,
      #1c2030 75%
    );
    background-size: 200% 100%;
    animation: shimmer 1.4s infinite;
  `,
])

function Skeleton() {
    return (
        <SkeletonWrapper>
            <SkeletonLine width="90%" />
            <SkeletonLine width="75%" />
            <SkeletonLine width="60%" />
        </SkeletonWrapper>
    )
}

// ── Status label text ──
function statusText(status) {
    if (status === 'streaming' || status === 'loading') return 'Streaming…'
    if (status === 'error') return 'Error'
    if (status === 'done') return 'Done'
    return ''
}

export default function ProviderPanel({
    providerKey,
    label,
    content,
    status,
    error,
}) {
    const renderedHtml = useMemo(() => {
        if (error) return `<span style="color:#f87171">Error: ${error}</span>`
        return renderMarkdown(content || '')
    }, [content, error])

    return (
        <Panel providerKey={providerKey}>
            <Header>
                <Dot providerKey={providerKey} />
                <Label>{label}</Label>
                <Status status={status}>{statusText(status)}</Status>
            </Header>
            <Body>
                {status === 'loading' && !content ? (
                    <Skeleton />
                ) : (
                    <>
                        <div dangerouslySetInnerHTML={{ __html: renderedHtml }} />
                        {status === 'streaming' && <Cursor />}
                    </>
                )}
            </Body>
        </Panel>
    )
}
