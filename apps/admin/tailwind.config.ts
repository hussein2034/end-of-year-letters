import type { Config } from 'tailwindcss';

/**
 * Admin tokens — same palette as apps/web and docs/DESIGN_SYSTEM_PDF.md:
 * burgundy #5a0f1e, ink #2a0d12, gold #c69c4a (soft) / #8a6a1f (text on
 * cream), cream/blush ground, envelope cream #f3dfae. The shared @letters/ui
 * classes resolve against these names, so keep them in step with web.
 */
export default {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    '../../packages/ui/index.tsx',
    '../../packages/ui/classes.ts',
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
          envelope: '#f3dfae',
        },
        gold: {
          DEFAULT: '#8a6a1f',
          dark: '#a67f33',
          soft: '#e3c98c',
          bright: '#c69c4a',
          tint: '#f6ecd4',
        },
        ink: {
          DEFAULT: '#2a0d12',
          soft: '#5c4750',
          mute: '#8a767e',
        },
      },
      fontFamily: {
        sans: ['var(--font-figtree)', 'system-ui', 'sans-serif'],
        serif: ['var(--font-playfair)', 'Georgia', 'serif'],
        hand: ['var(--font-caveat)', 'cursive'],
      },
      borderRadius: {
        card: '1.625rem',
      },
      boxShadow: {
        card: '0 16px 38px rgba(122,74,40,0.12), inset 0 1px 0 rgba(255,255,255,0.85)',
        lift: '0 20px 44px rgba(90,15,30,0.18), inset 0 1px 0 rgba(255,255,255,0.9)',
        glass: '0 18px 42px rgba(122,74,40,0.20), inset 0 1px 0 #fff',
      },
    },
  },
  plugins: [],
} satisfies Config;
