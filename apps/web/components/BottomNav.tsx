'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Mail, PenLine, Briefcase, User } from 'lucide-react';

const ITEMS = [
  { href: '/', label: 'Home', icon: Home, match: (p: string) => p === '/' },
  { href: '/letters', label: 'Letters', icon: Mail, match: (p: string) => p.startsWith('/letters') || p.startsWith('/inbox') },
  { href: '/write', label: 'Create', icon: PenLine, match: (p: string) => p.startsWith('/write') },
  { href: '/business', label: 'Business', icon: Briefcase, match: (p: string) => p.startsWith('/business') },
  { href: '/profile', label: 'Profile', icon: User, match: (p: string) => p.startsWith('/profile') || p.startsWith('/u/') },
];

/** Glass bottom nav — always present on every page. */
export default function BottomNav() {
  const pathname = usePathname() || '/';
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]"
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-between rounded-[1.75rem] border border-white/50 bg-white/55 px-2 py-2 shadow-[0_12px_40px_rgba(107,18,41,0.18)] backdrop-blur-xl">
        {ITEMS.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          const isCreate = label === 'Create';
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-2xl px-1 py-1.5 text-[11px] font-semibold transition ${
                isCreate
                  ? 'bg-burgundy text-white shadow-md hover:bg-burgundy-dark'
                  : active
                    ? 'bg-burgundy/10 text-burgundy'
                    : 'text-stone-600 hover:text-burgundy'
              }`}
            >
              <Icon size={20} strokeWidth={active || isCreate ? 2.4 : 2} />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
