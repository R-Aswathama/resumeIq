/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          300: '#7dd3fc',
          400: '#38bdf8',
          500: '#0ea5e9',
          600: '#007ba7',
          700: '#0369a1',
          800: '#075985',
          900: '#0c4a6e',
          950: '#04273a',
        },
        surface: {
          DEFAULT: 'var(--color-bg-surface)',
          elevated: 'var(--color-bg-surface-elevated)',
          subtle: 'var(--color-bg-surface-subtle)',
          hover: 'var(--color-bg-surface-hover)',
        },
        page: 'var(--color-bg-page)',
        'border-theme': {
          DEFAULT: 'var(--color-border-subtle)',
          strong: 'var(--color-border-default)',
        },
        content: {
          primary: 'var(--color-text-primary)',
          secondary: 'var(--color-text-secondary)',
          muted: 'var(--color-text-muted)',
          faint: 'var(--color-text-faint)',
        },
      },
      boxShadow: {
        glow: '0 8px 24px -12px rgba(15, 23, 42, 0.16)',
      },
    },
  },
  plugins: [],
}
