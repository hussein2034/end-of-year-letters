import type { Config } from 'tailwindcss';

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
        burgundy: { DEFAULT: '#6b1229', dark: '#5a0f1e' },
        cream: '#fff8e7',
        gold: '#c69c4a',
      },
      fontFamily: {
        serif: ['Georgia', "'Times New Roman'", 'serif'],
      },
    },
  },
  plugins: [],
} satisfies Config;
