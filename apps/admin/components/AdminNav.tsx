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
 * Admin navigation in two presentations of the same links, both on the dark
 * burgundy ground:
 * - `sidebar`: vertical pill list for the >=lg sidebar.
 * - `top`: horizontally scrolling pill row for the tablet/mobile top bar.
 * The current section gets aria-current="page" plus the envelope-cream pill
 * with burgundy text; inactive pills are translucent cream glass.
 */
export function AdminNav({ variant }: { variant: 'sidebar' | 'top' }) {
  const pathname = usePathname();
  const sidebar = variant === 'sidebar';

  return (
    <nav aria-label={sidebar ? 'Admin' : 'Admin sections'}>
      <ul
        className={
          sidebar
            ? 'flex flex-col gap-1.5'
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
                  'group flex items-center gap-2.5 rounded-full text-sm font-semibold transition duration-150 active:scale-[0.98] motion-reduce:transition-none',
                  focusRingClass,
                  sidebar ? 'px-4 py-2.5' : 'border px-4 py-2',
                  current
                    ? 'bg-gradient-to-b from-cream-paper to-cream-envelope text-burgundy-dark shadow-[0_10px_24px_rgba(0,0,0,0.35),inset_0_1px_0_#fff]'
                    : sidebar
                      ? 'text-cream/75 hover:bg-cream/10 hover:text-cream'
                      : 'border-cream/25 bg-cream/10 text-cream/85 backdrop-blur hover:border-gold-soft/60 hover:bg-cream/20 hover:text-cream',
                )}
              >
                <Icon
                  size={17}
                  aria-hidden
                  className={cx(
                    'shrink-0 transition-transform duration-150 group-hover:-rotate-6 motion-reduce:transition-none',
                    current ? 'text-burgundy' : 'text-gold-bright',
                  )}
                />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
