/** @type {import('tailwindcss').Config} */
export default {
    content: ['./index.html', './src/**/*.{js,jsx}'],
    theme: {
        extend: {
            colors: {
                bg: '#0d0f14',
                surface: '#151820',
                surface2: '#1c2030',
                'text-main': '#e2e8f0',
                'text-dim': '#8899aa',
                accent: '#6c8ef7',
                openai: '#10a37f',
                anthropic: '#d97706',
                gemini: '#4285f4',
                grok: '#a855f7',
            },
            spacing: {
                sidebar: '240px',
            },
            borderRadius: {
                panel: '12px',
            },
        },
    },
    plugins: [],
}
