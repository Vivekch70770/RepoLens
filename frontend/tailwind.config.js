const rgb = (v) => `rgb(var(--${v}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: rgb('bg'), panel: rgb('panel'), raised: rgb('raised'), line: rgb('line'),
        fg: rgb('fg'), muted: rgb('muted'), accent: rgb('accent'), violet: rgb('violet'), teal: rgb('teal'),
        ok: rgb('ok'), warn: rgb('warn'), bad: rgb('bad'),
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      transitionTimingFunction: {
        snappy: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
}
