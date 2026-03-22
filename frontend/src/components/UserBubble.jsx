import React from 'react'
import tw from 'twin.macro'
import styled from '@emotion/styled'

const Bubble = styled.div(() => [
    tw`col-span-full rounded-panel py-3.5 px-[18px]`,
    tw`text-sm leading-relaxed text-text-main`,
    tw`bg-accent/10 border border-accent/25`,
    `backdrop-filter: blur(8px);`,
])

export default function UserBubble({ text }) {
    return <Bubble>{text}</Bubble>
}
