/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        royal: {
          50: 'rgb(var(--brand-primary-light-rgb) / <alpha-value>)',
          100: 'rgb(var(--brand-primary-light-rgb) / <alpha-value>)',
          200: 'rgb(var(--brand-primary-rgb) / 0.25)',
          300: 'rgb(var(--brand-primary-rgb) / 0.45)',
          400: 'rgb(var(--brand-primary-rgb) / 0.75)',
          500: 'rgb(var(--brand-primary-rgb) / 0.9)',
          600: 'rgb(var(--brand-primary-rgb) / <alpha-value>)',
          700: 'rgb(var(--brand-primary-hover-rgb) / <alpha-value>)',
          800: 'rgb(var(--brand-primary-hover-rgb) / <alpha-value>)',
          900: 'rgb(var(--brand-primary-hover-rgb) / <alpha-value>)',
        },
        gold: {
          50: 'rgb(var(--brand-accent-rgb) / 0.1)',
          100: 'rgb(var(--brand-accent-rgb) / 0.18)',
          200: 'rgb(var(--brand-accent-rgb) / 0.35)',
          300: 'rgb(var(--brand-accent-rgb) / 0.55)',
          400: 'rgb(var(--brand-accent-rgb) / 0.8)',
          500: 'rgb(var(--brand-accent-rgb) / <alpha-value>)',
          600: 'rgb(var(--brand-accent-rgb) / <alpha-value>)',
          700: 'rgb(var(--brand-accent-rgb) / <alpha-value>)',
        },
        alabaster: 'var(--brand-surface)',
        obsidian: 'var(--dark-bg, #0B0912)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        luxury: '0 4px 20px -2px rgba(15, 23, 42, 0.05)',
        'luxury-lg': '0 10px 30px -4px rgba(15, 23, 42, 0.08)',
        'royal-glow': '0 6px 20px -4px rgb(var(--brand-primary-rgb, 30 86 201) / 0.35)',
        'gold-glow': '0 6px 20px -4px rgb(var(--brand-accent-rgb, 197 155 39) / 0.3)',
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
      },
    },
  },
  plugins: [],
}
