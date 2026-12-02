/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bloomberg: {
          bg: '#000000',
          panel: '#0a0a0a',
          border: '#1a1a1a',
          text: '#e0e0e0',
          textMuted: '#888888',
          accent: '#ffb400',
          accentDim: '#cc9000',
          green: '#00d47e',
          greenDim: '#00aa63',
          red: '#ff4444',
          redDim: '#cc3333',
        }
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      gridTemplateColumns: {
        'dashboard': 'repeat(12, minmax(0, 1fr))',
      },
    },
  },
  plugins: [],
}