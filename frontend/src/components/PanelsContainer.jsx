import React from 'react'
import tw from 'twin.macro'
import styled from '@emotion/styled'
import UserBubble from './UserBubble'
import ProviderPanel from './ProviderPanel'

const ScrollWrapper = styled.div(() => [
    tw`flex-1 overflow-y-auto`,
])

const Grid = styled.div(() => [
    tw`p-5 grid gap-4 content-start`,
    `grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));`,
])

const EmptyState = styled.div(() => [
    tw`col-span-full flex items-center justify-center`,
    tw`h-full min-h-[200px]`,
    tw`text-text-dim text-sm text-center`,
])

const Code = styled.code(() => [
    tw`bg-surface2 py-0.5 px-1.5 rounded font-mono`,
])

export default function PanelsContainer({ exchanges, providers }) {
    if (exchanges.length === 0) {
        return (
            <ScrollWrapper>
                <Grid>
                    <EmptyState>
                        <p>
                            Configure your API keys in <Code>config.json</Code>, then send a
                            prompt.
                        </p>
                    </EmptyState>
                </Grid>
            </ScrollWrapper>
        )
    }

    return (
        <ScrollWrapper>
            <Grid>
                {exchanges.map((exchange, i) => (
                    <React.Fragment key={i}>
                        <UserBubble text={exchange.userText} />
                        {Object.entries(exchange.panels).map(([key, panel]) => (
                            <ProviderPanel
                                key={`${i}-${key}`}
                                providerKey={key}
                                label={panel.label}
                                content={panel.content}
                                status={panel.status}
                                error={panel.error}
                            />
                        ))}
                    </React.Fragment>
                ))}
            </Grid>
        </ScrollWrapper>
    )
}
