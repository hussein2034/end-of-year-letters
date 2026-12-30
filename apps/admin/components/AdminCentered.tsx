import { Mail } from 'lucide-react';
import { Card } from '@letters/ui';
import { cx } from '@letters/ui/classes';

/**
 * Stamp motif (design system): burgundy stamp with dashed cream
 * perforation border and a slight rotation. `cream` flips it to envelope
 * cream for the dark burgundy sidebar/top bar.
 */
export function AdminStamp({
  tone = 'burgundy',
  className = '',
}: {
  tone?: 'burgundy' | 'cream';
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cx(
        'admin-stamp flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px]',
        tone === 'cream' && 'admin-stamp-cream',
        className,
      )}
    >
      <Mail size={21} />
    </span>
  );
}

/**
 * Centred single-card frame for login / denied / error / not-found:
 * stamp, gold eyebrow, Playfair title, then a glass card topped with the
 * airmail stripe. Desktop-first measure, full-width usable on mobile.
 */
export function AdminCentered({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12 sm:max-w-lg">
      <div className="flex items-end gap-4">
        <AdminStamp className="h-14 w-14" />
        <div className="min-w-0 pb-0.5">
          <p className="admin-eyebrow">End-of-Year Letters</p>
          <p aria-hidden className="font-hand text-2xl leading-none text-burgundy-soft">
            the letters desk
          </p>
        </div>
      </div>
      <h1 className="mt-5 font-serif text-4xl font-bold leading-tight text-burgundy-dark sm:text-[2.75rem]">
        {title}
      </h1>
      {intro ? <div className="mt-2.5 text-sm leading-6 text-ink-soft">{intro}</div> : null}
      <Card padding="lg" className="admin-glass relative mt-7 overflow-hidden">
        <span aria-hidden className="admin-airmail absolute inset-x-0 top-0 h-1.5" />
        {children}
      </Card>
    </main>
  );
}
