import Link from 'next/link';
import { ChevronLeft, ChevronRight, Mail } from 'lucide-react';
import { EmptyState as UiEmptyState, Notice } from '@letters/ui';
import { buttonClassName, cx, focusRingClass } from '@letters/ui/classes';
import { AdminNav } from './AdminNav';
import { LogoutButton } from './LogoutButton';

/** One-line context under each page title, keyed by the title pages pass. */
const SUBTITLES: Record<string, string> = {
  Overview: 'Accounts, letters, reports and visits at a glance.',
  Accounts: 'Every registered account and how much they have written.',
  Letters: 'Letter metadata only — message bodies are never shown in admin.',
  Reports: 'Moderation queue for reported letters.',
  Locations: 'Aggregate visit counts by place. No IPs, no per-user rows.',
  'Audit log': 'Admin actions, recorded as they happen.',
};

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-burgundy text-gold shadow-sm">
        <Mail size={19} aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[11px] font-semibold uppercase tracking-[0.18em] text-burgundy">
          End-of-Year Letters
        </span>
        <span className="block font-serif text-lg font-bold leading-tight text-burgundy-dark">Admin</span>
      </span>
    </div>
  );
}

/**
 * Desktop-first admin frame:
 * - >=lg: sticky left sidebar (brand, vertical nav, signed-in account).
 * - <lg (tablet): top bar with brand/account, then a scrolling nav row.
 * - mobile: the same top bar stacked, content in a single column.
 * Tables keep their own horizontal scroll inside TableWrap.
 */
export function AdminShell({
  title,
  description,
  email,
  children,
}: {
  title: string;
  description?: string;
  email?: string | null;
  children: React.ReactNode;
}) {
  const subtitle = description ?? SUBTITLES[title];
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#admin-main"
        className={cx(
          'sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-burgundy focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white',
          focusRingClass,
        )}
      >
        Skip to content
      </a>

      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-[#ecdfc2] bg-white/60 px-5 py-6 backdrop-blur lg:flex">
        <Brand />
        <AdminNav variant="sidebar" />
        <div className="mt-auto border-t border-[#ecdfc2] pt-4">
          {email ? (
            <p className="mb-3 truncate text-xs text-stone-500" title={email}>
              Signed in as
              <span className="block truncate text-sm font-medium text-burgundy-dark">{email}</span>
            </p>
          ) : null}
          <LogoutButton />
        </div>
      </aside>

      <div className="min-w-0">
        {/* Top bar (tablet + mobile) */}
        <header className="border-b border-[#ecdfc2] bg-white/60 backdrop-blur lg:hidden">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-6">
            <div className="mr-auto">
              <Brand />
            </div>
            {email ? (
              <span className="hidden max-w-56 truncate text-sm text-stone-600 sm:block" title={email}>
                {email}
              </span>
            ) : null}
            <LogoutButton />
          </div>
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
            <AdminNav variant="top" />
          </div>
        </header>

        <main id="admin-main" className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <header className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-burgundy lg:hidden">
              End-of-Year Letters
            </p>
            <h1 className="font-serif text-3xl font-bold text-burgundy-dark sm:text-4xl">{title}</h1>
            {subtitle ? <p className="mt-1.5 max-w-2xl text-sm leading-6 text-stone-600">{subtitle}</p> : null}
            <div aria-hidden className="mt-4 h-px bg-gradient-to-r from-gold/70 via-gold/30 to-transparent" />
          </header>
          {children}
        </main>
      </div>
    </div>
  );
}

export function SetupNotice({ message }: { message: string }) {
  return (
    <Notice kind="warn" title="Setup needed">
      <p>{message}</p>
      <p className="mt-2">
        Nothing here reads or writes production data. Production main stays untouched until the merge gate passes.
      </p>
    </Notice>
  );
}

export function ErrorNotice({ message }: { message: string }) {
  return (
    <Notice kind="error" title="Could not load this data">
      <p className="break-words">{message}</p>
    </Notice>
  );
}

export function EmptyState({
  message,
  title,
  action,
}: {
  message: string;
  title?: string;
  action?: React.ReactNode;
}) {
  return <UiEmptyState title={title} body={message} action={action} />;
}

/** Stat card linking into the matching admin section. */
export function StatCard({
  label,
  value,
  href,
  icon,
  hint,
}: {
  label: string;
  value: number;
  href: string;
  icon?: React.ReactNode;
  hint?: string;
}) {
  return (
    <Link
      href={href}
      className={cx(
        'group block rounded-3xl border border-[#ecdfc2] bg-white/85 p-5 shadow-[0_8px_30px_rgba(107,18,41,0.07)] transition hover:-translate-y-0.5 hover:border-gold/60 hover:shadow-[0_12px_36px_rgba(107,18,41,0.12)] motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        focusRingClass,
      )}
    >
      <span className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-stone-600">{label}</span>
        {icon ? (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-burgundy/5 text-burgundy transition-colors group-hover:bg-gold/20">
            {icon}
          </span>
        ) : null}
      </span>
      <span className="mt-2 block font-serif text-4xl font-bold tabular-nums text-burgundy-dark">
        {value.toLocaleString()}
      </span>
      {hint ? <span className="mt-1 block text-xs text-stone-500">{hint}</span> : null}
    </Link>
  );
}

/**
 * Horizontally scrolling table region. Focusable + labelled so keyboard
 * users can scroll wide tables on small screens.
 */
export function TableWrap({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cx('admin-scroll overflow-x-auto rounded-3xl border border-[#ecdfc2] bg-white/85 shadow-[0_8px_30px_rgba(107,18,41,0.07)]', focusRingClass)}
    >
      {children}
    </div>
  );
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
  const disabledClass = buttonClassName({ variant: 'secondary', size: 'sm', className: 'pointer-events-none opacity-40' });
  return (
    <nav aria-label="Pagination" className="mt-5 flex flex-wrap items-center gap-3 text-sm">
      {page > 1 ? (
        <Link className={buttonClassName({ variant: 'secondary', size: 'sm' })} href={hrefFor(page - 1)} rel="prev">
          <ChevronLeft size={15} aria-hidden /> Previous
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledClass}>
          <ChevronLeft size={15} aria-hidden /> Previous
        </span>
      )}
      <span className="tabular-nums text-stone-600" aria-current="page">
        Page <strong className="text-burgundy-dark">{page}</strong> of {pages}
      </span>
      {page < pages ? (
        <Link className={buttonClassName({ variant: 'secondary', size: 'sm' })} href={hrefFor(page + 1)} rel="next">
          Next <ChevronRight size={15} aria-hidden />
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledClass}>
          Next <ChevronRight size={15} aria-hidden />
        </span>
      )}
    </nav>
  );
}

export const tableClass = 'admin-table w-full min-w-[680px] text-left text-sm';
export const thClass = 'px-4 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500';
export const tdClass = 'px-4 py-3 align-top';
/** Kept for compatibility; prefer TableWrap for new tables. */
export const cardClass =
  'admin-scroll overflow-x-auto rounded-3xl border border-[#ecdfc2] bg-white/85 shadow-[0_8px_30px_rgba(107,18,41,0.07)]';
