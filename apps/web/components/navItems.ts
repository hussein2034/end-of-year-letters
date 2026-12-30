import { Briefcase, Home, Mail, PenLine, User } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
};

/** Primary destinations — identical in the desktop top nav and the
 *  mobile/tablet glass bottom nav. Business is always visible. */
export const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Home', icon: Home, match: (p) => p === '/' },
  { href: '/letters', label: 'Letters', icon: Mail, match: (p) => p.startsWith('/letters') || p.startsWith('/inbox') },
  { href: '/write', label: 'Create', icon: PenLine, match: (p) => p.startsWith('/write') },
  { href: '/business', label: 'Business', icon: Briefcase, match: (p) => p.startsWith('/business') },
  { href: '/profile', label: 'Profile', icon: User, match: (p) => p.startsWith('/profile') || p.startsWith('/u/') },
];
