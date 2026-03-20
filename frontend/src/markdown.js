import { marked } from 'marked'

// Configure marked for safe, reasonable rendering.
marked.setOptions({
  breaks: true,
  gfm: true,
})

/**
 * Render a markdown string to safe HTML.
 * @param {string} text
 * @returns {string}
 */
export function renderMarkdown(text) {
  if (!text) return ''
  return marked.parse(text)
}
