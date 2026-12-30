import Link from 'next/link';
import { LogoutButton } from './LogoutButton';

const NAV = [
  { href: '/', label: 'Overview' },
  { href: '/accounts', label: 'Accounts' },
  { href: '/letters', label: 'Letters' },
  { href: '/reports', label: 'Reports' },
  { href: '/locations', label: 'Locations' },
  { href: '/audit', label: 'Audit log' },
] as const;

export function AdminShell({
  title,
  email,
  children,
}: {
  title: string;
  email?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-6xl px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center gap-3 border-b border-[#e8dcc3] pb-4">
        <div className="mr-auto">
          <p className="text-xs font-semibold uppercase tracking-widest text-burgundy">End-of-Year Letters</p>
          <h1 className="text-2xl font-bold">{title}</h1>
        </div>
        {email ? <span className="text-sm text-neutral-600">{email}</span> : null}
        <LogoutButton />
      </header>
      <nav aria-label="Admin" className="flex flex-wrap gap-2 py-4">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-full border border-[#e0d2ae] bg-white px-4 py-1.5 text-sm font-medium hover:border-burgundy hover:text-burgundy"
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <main>{children}</main>
    </div>
  );
}

export function SetupNotice({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
      <h2 className="mb-1 text-base font-semibold">Setup needed</h2>
      <p>{message}</p>
      <p className="mt-2">
        Nothing here reads or writes production data. Production main stays untouched until the merge gate passes.
      </p>
    </div>
  );
}

export function ErrorNotice({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-5 text-sm text-red-950">
      <h2 className="mb-1 text-base font-semibold">Could not load this data</h2>
      <p>{message}</p>
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <p className="rounded-2xl bg-white p-6 text-sm text-neutral-600">{message}</p>;
}

export function Pagination({
  page,
  pages,
  hrefFor,
}: {
  page: number;
  pages: number;
  hrefFor: (page: number) => string;
}) {
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center gap-3 text-sm">
      {page > 1 ? (
        <Link className="font-medium text-burgundy underline" href={hrefFor(page - 1)}>
          ← Previous
        </Link>
      ) : null}
      <span>
        Page {page} of {pages}
      </span>
      {page < pages ? (
        <Link className="font-medium text-burgundy underline" href={hrefFor(page + 1)}>
          Next →
        </Link>
      ) : null}
    </div>
  );
}

export const tableClass = 'w-full min-w-[640px] text-left text-sm';
export const thClass = 'px-4 py-3 font-semibold text-neutral-600';
export const tdClass = 'px-4 py-3 align-top';
export const cardClass = 'overflow-x-auto rounded-2xl bg-white shadow-sm';
