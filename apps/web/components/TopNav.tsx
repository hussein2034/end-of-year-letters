'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PenLine } from 'lucide-react';
import { NAV_ITEMS } from '@/components/navItems';

const SECONDARY = [
  { href: '/guide', label: 'Guide', match: (p: string) => p.startsWith('/guide') },
  { href: '/birthdays', label: 'Birthdays', match: (p: string) => p.startsWith('/birthdays') },
  { href: '/contact', label: 'Contact', match: (p: string) => p.startsWith('/contact') },
];

/**
 * Desktop top navigation (lg and up). Below lg it is hidden and the
 * glass bottom nav is always present instead (375px Figma parity).
 */
export default function TopNav() {
  const pathname = usePathname() || '/';
  return (
    <header className="sticky top-0 z-50 hidden lg:block">
      <div className="glass border-x-0 border-t-0">
        <nav
          aria-label="Main"
          className="mx-auto flex h-[4.5rem] w-full max-w-7xl items-center gap-2 px-8"
        >
          <Link
            href="/"
            aria-label="Letters — home"
            className="mr-4 flex shrink-0 items-center gap-3 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-burgundy font-serif text-xl font-bold text-cream shadow-seal ring-2 ring-gold/60">
              L
            </span>
            <span className="leading-tight">
              <span className="block font-serif text-xl font-bold text-burgundy-dark">Letters</span>
              <span className="block text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
                End-of-Year
              </span>
            </span>
          </Link>

          <ul className="flex items-center gap-1">
            {NAV_ITEMS.filter((item) => item.label !== 'Create').map(({ href, label, icon: Icon, match }) => {
              const active = match(pathname);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-gold ${
                      active
                        ? 'bg-burgundy text-white shadow-sm'
                        : 'text-burgundy-dark hover:bg-burgundy/10 hover:text-burgundy'
                    }`}
                  >
                    <Icon size={17} strokeWidth={active ? 2.4 : 2} aria-hidden />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>

          <ul className="ml-2 flex items-center gap-1 border-l border-burgundy/15 pl-3">
            {SECONDARY.map(({ href, label, match }) => {
              const active = match(pathname);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={`rounded-full px-3 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-gold ${
                      active ? 'bg-gold/25 text-burgundy-dark' : 'text-stone-600 hover:text-burgundy'
                    }`}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>

          <Link
            href="/write"
            aria-current={pathname.startsWith('/write') ? 'page' : undefined}
            className="ml-auto flex shrink-0 items-center gap-2 rounded-full bg-burgundy px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-burgundy-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-cream"
          >
            <PenLine size={16} aria-hidden />
            Create a letter
          </Link>
        </nav>
      </div>
    </header>
  );
}
