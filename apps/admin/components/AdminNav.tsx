'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Flag, LayoutDashboard, Mail, MapPin, ScrollText, Users } from 'lucide-react';
import { cx, focusRingClass } from '@letters/ui/classes';

const NAV = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/accounts', label: 'Accounts', icon: Users },
  { href: '/letters', label: 'Letters', icon: Mail },
  { href: '/reports', label: 'Reports', icon: Flag },
  { href: '/locations', label: 'Locations', icon: MapPin },
  { href: '/audit', label: 'Audit log', icon: ScrollText },
] as const;

function isCurrent(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Admin navigation in two presentations of the same links:
 * - `sidebar`: vertical list for the >=lg sidebar.
 * - `top`: horizontally scrolling row for tablet/mobile top bar.
 * The current section gets aria-current="page" plus the burgundy fill.
 */
export function AdminNav({ variant }: { variant: 'sidebar' | 'top' }) {
  const pathname = usePathname();
  const sidebar = variant === 'sidebar';

  return (
    <nav aria-label={sidebar ? 'Admin' : 'Admin sections'}>
      <ul
        className={
          sidebar
            ? 'flex flex-col gap-1'
            : 'admin-scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6'
        }
      >
        {NAV.map((item) => {
          const current = isCurrent(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href} className={sidebar ? undefined : 'shrink-0'}>
              <Link
                href={item.href}
                aria-current={current ? 'page' : undefined}
                className={cx(
                  'flex items-center gap-2.5 rounded-full text-sm font-medium transition-colors',
                  focusRingClass,
                  sidebar ? 'px-4 py-2.5' : 'border px-4 py-2',
                  current
                    ? 'bg-burgundy text-white shadow-sm'
                    : sidebar
                      ? 'text-stone-700 hover:bg-burgundy/5 hover:text-burgundy'
                      : 'border-[#e0d2ae] bg-white/85 text-stone-700 hover:border-burgundy/50 hover:text-burgundy',
                )}
              >
                <Icon size={17} aria-hidden className={current ? 'text-gold' : 'text-gold/80'} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
