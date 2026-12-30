'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV_ITEMS } from '@/components/navItems';

/**
 * Glass bottom nav — always present on mobile and tablet (below lg,
 * incl. 375px Figma parity). At lg+ the desktop top nav replaces it.
 */
export default function BottomNav() {
  const pathname = usePathname() || '/';
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] lg:hidden"
    >
      <div className="glass mx-auto flex max-w-lg items-stretch justify-between rounded-[1.75rem] bg-white/55 px-2 py-2">
        {NAV_ITEMS.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          const isCreate = label === 'Create';
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-2xl px-1 py-1.5 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-gold ${
                isCreate
                  ? 'bg-burgundy text-white shadow-md hover:bg-burgundy-dark'
                  : active
                    ? 'bg-burgundy/10 text-burgundy'
                    : 'text-stone-600 hover:text-burgundy'
              }`}
            >
              <Icon size={20} strokeWidth={active || isCreate ? 2.4 : 2} aria-hidden />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
