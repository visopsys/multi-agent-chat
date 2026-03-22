import React, { useRef, useCallback } from 'react'
import tw from 'twin.macro'
import styled from '@emotion/styled'

const Wrapper = styled.div(() => [
    tw`border-t border-white/10 px-5 py-3 bg-surface`,
])

const Form = styled.form(() => [
    tw`flex gap-2.5 items-end`,
])

const Textarea = styled.textarea(() => [
    tw`flex-1 bg-surface2 border border-white/10 rounded-[10px]`,
    tw`text-text-main text-sm leading-relaxed`,
    tw`py-2.5 px-3.5 resize-none`,
    tw`max-h-[200px] overflow-y-auto`,
    tw`transition-colors duration-150`,
    tw`font-[inherit]`,
    tw`focus:(outline-none border-accent)`,
    tw`placeholder:text-text-dim`,
])

const SendButton = styled.button(() => [
    tw`bg-accent text-white border-none rounded-[10px]`,
    tw`py-2.5 px-5 text-sm font-semibold`,
    tw`cursor-pointer whitespace-nowrap shrink-0`,
    tw`transition-all duration-150`,
    tw`hover:opacity-90`,
    tw`active:scale-[0.97]`,
    tw`disabled:(opacity-40 cursor-not-allowed)`,
])

export default function PromptInput({ onSend, disabled }) {
    const textareaRef = useRef(null)

    const autoResize = useCallback(() => {
        const el = textareaRef.current
        if (!el) return
        el.style.height = 'auto'
        el.style.height = Math.min(el.scrollHeight, 200) + 'px'
    }, [])

    const handleSubmit = (e) => {
        e.preventDefault()
        const text = textareaRef.current?.value.trim()
        if (!text || disabled) return
        onSend(text)
        textareaRef.current.value = ''
        autoResize()
    }

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            handleSubmit(e)
        }
    }

    return (
        <Wrapper>
            <Form onSubmit={handleSubmit}>
                <Textarea
                    ref={textareaRef}
                    placeholder="Send a message to all providers…"
                    rows={1}
                    autoFocus
                    disabled={disabled}
                    onInput={autoResize}
                    onKeyDown={handleKeyDown}
                />
                <SendButton type="submit" disabled={disabled}>
                    Send
                </SendButton>
            </Form>
        </Wrapper>
    )
}
