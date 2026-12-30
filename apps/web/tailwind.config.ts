import type { Config } from 'tailwindcss';

/**
 * Letters design tokens (desktop-first; 375px Figma parity on mobile).
 * Palette is fixed by the Figma reference: cream #fff8e7,
 * burgundy #6b1229 / #5a0f1e, gold #c69c4a. Extra shades are tints of
 * those hues only — do not introduce new brand hues.
 */
export default {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
    '../../packages/ui/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        burgundy: {
          DEFAULT: '#5a0f1e',
          dark: '#4a0c1c',
          deep: '#430b17',
          soft: '#8a2a44',
          tint: '#f7e3e8',
          mist: '#fbf0f2',
        },
        cream: {
          DEFAULT: '#f8ecdc',
          deep: '#f7ecd2',
          paper: '#fffdf5',
        },
        gold: {
          DEFAULT: '#8a6a1f',
          dark: '#a67f33',
          soft: '#e3c98c',
          tint: '#f6ecd4',
        },
        ink: {
          DEFAULT: '#2b0a12',
          soft: '#5c4750',
          mute: '#8a767e',
        },
        danger: { DEFAULT: '#b91c1c', dark: '#991b1b', tint: '#fef2f2' },
        success: { DEFAULT: '#047857', tint: '#ecfdf5' },
        warning: { DEFAULT: '#b45309', tint: '#fffbeb' },
        info: { DEFAULT: '#0369a1', tint: '#f0f9ff' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', "'Segoe UI'", 'sans-serif'],
        serif: ["'Playfair Display'", 'Georgia', 'serif'],
      },
      maxWidth: {
        shell: '80rem',
        'shell-wide': '72rem',
        reading: '42rem',
      },
      borderRadius: {
        card: '1.5rem',
      },
      boxShadow: {
        card: '0 8px 30px rgba(107,18,41,0.08)',
        lift: '0 16px 44px rgba(107,18,41,0.16)',
        glass: '0 12px 40px rgba(107,18,41,0.18)',
        seal: '0 18px 40px rgba(90,15,30,0.35)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'pop-in': {
          from: { opacity: '0', transform: 'translateY(10px) scale(0.98)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          from: { backgroundPosition: '200% 0' },
          to: { backgroundPosition: '-200% 0' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.2s ease both',
        'pop-in': 'pop-in 0.25s cubic-bezier(0.22,1,0.36,1) both',
        'toast-in': 'toast-in 0.25s cubic-bezier(0.22,1,0.36,1) both',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
