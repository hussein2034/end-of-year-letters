import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState as UiEmptyState, Notice } from '@letters/ui';
import { buttonClassName, cx, focusRingClass } from '@letters/ui/classes';
import { AdminNav } from './AdminNav';
import { LogoutButton } from './LogoutButton';
import { SampleBanner } from './SampleBanner';

/** One-line context under each page title, keyed by the title pages pass. */
const SUBTITLES: Record<string, string> = {
  Overview: 'Accounts, letters, reports and visits at a glance.',
  Accounts: 'Every registered account and how much they have written.',
  Letters: 'Letter metadata only — message bodies are never shown in admin.',
  Reports: 'Moderation queue for reported letters.',
  Locations: 'Aggregate visit counts by place. No IPs, no per-user rows.',
  'Audit log': 'Admin actions, recorded as they happen.',
};

/* Figma Admin Overview: plain Playfair wordmark on dark burgundy. */
function Brand(){return <span className="font-serif text-[26px] font-bold leading-none text-cream">Letters Admin</span>}

/**
 * Desktop-first admin frame (design system p.73):
 * - >=lg: sticky dark burgundy sidebar (stamp brand, vertical pill nav,
 *   signed-in account) beside the cream/blush lined ground.
 * - <lg (tablet/mobile): the same dark bar on top, then a scrolling pill
 *   nav row; content stacks in a single column.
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
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <a
        href="#admin-main"
        className={cx(
          'sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-burgundy focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-cream',
          focusRingClass,
        )}
      >
        Skip to content
      </a>

      {/* Sidebar (desktop) */}
      <aside className="admin-sidebar admin-on-dark sticky top-0 hidden h-dvh flex-col gap-9 overflow-y-auto px-7 py-9 lg:flex">
        <Brand />
        <AdminNav variant="sidebar" />
        <div className="mt-auto border-t border-cream/15 pt-4">
          {email ? (
            <p className="mb-3 truncate text-xs text-cream/60" title={email}>
              Signed in as
              <span className="block truncate text-sm font-medium text-cream">{email}</span>
            </p>
          ) : null}
        </div>
      </aside>

      <div className="min-w-0">
        {/* Top bar (tablet + mobile) */}
        <header className="admin-sidebar admin-on-dark relative lg:hidden">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-4 gap-y-3 px-5 pb-3 pt-6 sm:px-6">
            <div className="mr-auto">
              <Brand />
            </div>
            {email ? (
              <span className="hidden max-w-56 truncate text-sm text-cream/75 sm:block" title={email}>
                {email}
              </span>
            ) : null}
            <LogoutButton tone="dark" />
          </div>
          <div className="mx-auto w-full max-w-7xl px-4 pb-4 sm:px-6">
            <AdminNav variant="top" />
          </div>
        </header>

        <main id="admin-main" className="mx-auto w-full max-w-[1200px] px-5 py-7 sm:px-8 lg:px-12 lg:py-12">
          <header className="mb-8 flex flex-wrap items-start gap-4">
            <div className="mr-auto min-w-0">
              <h1 className="font-serif text-[36px] font-bold leading-tight text-[#2a0d12]">{title}</h1>
              {subtitle ? <p className="mt-1.5 max-w-2xl text-sm leading-6 text-ink-soft">{subtitle}</p> : null}
            </div>
            <span className="hidden lg:block"><LogoutButton /></span>
          </header>
          <SampleBanner />
          {children}
        </main>
      </div>
    </div>
  );
}

export function SetupNotice({ message }: { message: string }) {
  return (
    <Notice kind="warn" title="Setup needed" className="admin-notice-warn rounded-[20px]">
      <p>{message}</p>
      <p className="mt-2">
        Nothing here reads or writes production data. Production main stays untouched until the merge gate passes.
      </p>
    </Notice>
  );
}

export function ErrorNotice({ message }: { message: string }) {
  return (
    <Notice kind="error" title="Could not load this data" className="admin-notice-error rounded-[20px]">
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
  return <UiEmptyState title={title} body={message} action={action} className="admin-glass" />;
}

/* Figma stat card: gold label, Playfair figure, glass card. Icon/hint
   props kept for callers; Figma frame shows label + figure only. */
export function StatCard({label,value,href}:{label:string;value:number;href:string;icon?:React.ReactNode;hint?:string}){
 return(<Link href={href} className={cx('admin-glass group block min-h-[132px] p-6 transition duration-200 hover:-translate-y-0.5 active:scale-[0.98] motion-reduce:transition-none motion-reduce:hover:translate-y-0',focusRingClass)}>
 <span className="block text-[13px] font-bold text-gold">{label}</span>
 <span className="mt-4 block font-serif text-[34px] font-bold leading-none tabular-nums text-[#2a0d12]">{value.toLocaleString()}</span>
 </Link>)}

/**
 * Horizontally scrolling glass table region. Focusable + labelled so
 * keyboard users can scroll wide tables on small screens.
 */
export function TableWrap({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cx('admin-glass admin-scroll overflow-x-auto', focusRingClass)}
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
    <nav aria-label="Pagination" className="mt-5 flex flex-wrap items-center gap-2.5 text-sm">
      {page > 1 ? (
        <Link className={buttonClassName({ variant: 'secondary', size: 'sm' })} href={hrefFor(page - 1)} rel="prev">
          <ChevronLeft size={15} aria-hidden /> Previous
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledClass}>
          <ChevronLeft size={15} aria-hidden /> Previous
        </span>
      )}
      <span
        className="rounded-full border border-white/80 bg-[rgba(255,252,246,0.6)] px-3.5 py-1.5 tabular-nums text-ink-soft shadow-card backdrop-blur"
        aria-current="page"
      >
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
export const thClass = 'px-4 py-3 text-[11px] font-bold uppercase tracking-[0.14em] text-gold';
export const tdClass = 'px-4 py-3.5 align-top';
/** Kept for compatibility; prefer TableWrap for new tables. */
export const cardClass = 'admin-glass admin-scroll overflow-x-auto';
