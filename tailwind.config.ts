import type { Config } from 'tailwindcss'
import animate from 'tailwindcss-animate'
import typography from '@tailwindcss/typography'

const hsl = (v: string) => `hsl(var(${v}) / <alpha-value>)`

export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    container: { center: true, padding: { DEFAULT: '1.25rem', md: '2rem' }, screens: { '2xl': '1240px' } },
    extend: {
      screens: { nav: '1500px' },
      colors: {
        // Brend palitrasi (texnik topshiriq bo‘yicha)
        navy: { DEFAULT: '#071426', 900: '#071426', 800: '#0B1D36', 700: '#102746', 600: '#183559' },
        royal: { DEFAULT: '#2563EB', 600: '#2563EB', 500: '#3B78F2', 400: '#6597F6', 100: '#DCE7FD' },
        emerald: { DEFAULT: '#10B981', 600: '#0E9F70', 500: '#10B981', 100: '#D3F4E7' },
        gold: { DEFAULT: '#D4AF37', 600: '#B8952A', 400: '#E2C462', 100: '#F6EDCB' },
        background: hsl('--background'),
        foreground: hsl('--foreground'),
        surface: hsl('--surface'),
        elevated: hsl('--elevated'),
        muted: { DEFAULT: hsl('--muted'), foreground: hsl('--muted-foreground') },
        border: hsl('--border'),
        input: hsl('--input'),
        ring: hsl('--ring'),
        primary: { DEFAULT: hsl('--primary'), foreground: hsl('--primary-foreground') },
        success: { DEFAULT: hsl('--success'), foreground: hsl('--success-foreground') },
        warning: { DEFAULT: hsl('--warning'), foreground: hsl('--warning-foreground') },
        destructive: { DEFAULT: hsl('--destructive'), foreground: hsl('--destructive-foreground') },
        accent: { DEFAULT: hsl('--accent'), foreground: hsl('--accent-foreground') },
      },
      fontFamily: {
        sans: ['"Geologica Variable"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      fontSize: {
        // Modulli shkala (~1.25)
        '2xs': ['0.75rem', { lineHeight: '1rem' }],
        xs: ['0.8125rem', { lineHeight: '1.15rem' }],
        sm: ['0.875rem', { lineHeight: '1.35rem' }],
        base: ['1rem', { lineHeight: '1.65rem' }],
        lg: ['1.125rem', { lineHeight: '1.75rem' }],
        xl: ['1.25rem', { lineHeight: '1.8rem' }],
        '2xl': ['1.5625rem', { lineHeight: '2rem', letterSpacing: '-0.015em' }],
        '3xl': ['1.953rem', { lineHeight: '2.35rem', letterSpacing: '-0.02em' }],
        '4xl': ['2.441rem', { lineHeight: '2.8rem', letterSpacing: '-0.025em' }],
        '5xl': ['3.052rem', { lineHeight: '3.3rem', letterSpacing: '-0.03em' }],
        '6xl': ['3.815rem', { lineHeight: '4rem', letterSpacing: '-0.035em' }],
        '7xl': ['4.768rem', { lineHeight: '4.85rem', letterSpacing: '-0.04em' }],
      },
      borderRadius: {
        sm: '0.5rem',
        DEFAULT: '0.75rem',
        md: '0.875rem',
        lg: '1.125rem',
        xl: '1.5rem',
        '2xl': '2rem',
      },
      boxShadow: {
        soft: '0 1px 2px hsl(var(--shadow) / 0.06), 0 8px 24px -12px hsl(var(--shadow) / 0.18)',
        lift: '0 2px 4px hsl(var(--shadow) / 0.06), 0 24px 48px -24px hsl(var(--shadow) / 0.35)',
        glow: '0 0 0 1px hsl(217 91% 60% / 0.25), 0 12px 40px -12px hsl(217 91% 60% / 0.45)',
      },
      keyframes: {
        'gradient-shift': {
          '0%, 100%': { transform: 'translate3d(0,0,0) scale(1)' },
          '50%': { transform: 'translate3d(-4%,3%,0) scale(1.08)' },
        },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'accordion-down': { from: { height: '0' }, to: { height: 'var(--radix-accordion-content-height)' } },
        'accordion-up': { from: { height: 'var(--radix-accordion-content-height)' }, to: { height: '0' } },
      },
      animation: {
        'gradient-shift': 'gradient-shift 18s ease-in-out infinite',
        shimmer: 'shimmer 1.6s infinite',
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
      },
      typography: {
        DEFAULT: {
          css: {
            maxWidth: '68ch',
            '--tw-prose-body': 'hsl(var(--foreground) / 0.88)',
            '--tw-prose-headings': 'hsl(var(--foreground))',
            '--tw-prose-links': '#2563EB',
            '--tw-prose-bold': 'hsl(var(--foreground))',
            '--tw-prose-quotes': 'hsl(var(--foreground))',
            '--tw-prose-quote-borders': '#D4AF37',
            '--tw-prose-bullets': 'hsl(var(--muted-foreground))',
            '--tw-prose-counters': 'hsl(var(--muted-foreground))',
            '--tw-prose-th-borders': 'hsl(var(--border))',
            '--tw-prose-td-borders': 'hsl(var(--border))',
            'blockquote p:first-of-type::before': { content: 'none' },
            'blockquote p:last-of-type::after': { content: 'none' },
            blockquote: { fontStyle: 'normal', fontWeight: '500' },
          },
        },
      },
    },
  },
  plugins: [animate, typography],
} satisfies Config
