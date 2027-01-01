'use client';
import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

/**
 * Figma Web/Mobile dark variants: light/dark toggle.
 * UI preference only — stored locally, never sent to the backend.
 */
export function currentTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export default function ThemeToggle({ labelled = false }: { labelled?: boolean }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  useEffect(() => { setTheme(currentTheme()); }, []);
  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { window.localStorage.setItem('letters-theme', next); } catch { /* private mode */ }
    setTheme(next);
  }
  const label = theme === 'dark' ? 'Light mode' : 'Dark mode';
  if (labelled) {
    return (
      <button type="button" onClick={toggle} aria-label={label}
        className="pressable inline-flex items-center gap-2 rounded-full border border-white/85 bg-white/70 px-4 py-2 text-sm font-bold text-[#5a0f1e] shadow backdrop-blur hover:bg-white">
        {theme === 'dark' ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
        {label}
      </button>
    );
  }
  return (
    <button type="button" onClick={toggle} aria-label={label} title={label}
      className="pressable grid h-12 w-12 place-items-center rounded-full border border-white/85 bg-white/70 text-[#5a0f1e] shadow backdrop-blur hover:bg-white">
      {theme === 'dark' ? <Sun size={19} aria-hidden /> : <Moon size={19} aria-hidden />}
    </button>
  );
}
