import { Skeleton } from '@letters/ui';

/**
 * Loading placeholder mirroring the AdminShell frame (dark burgundy sidebar
 * on desktop, dark top bar + pill row below lg, centred stamp card for
 * login/denied) so content does not jump when data arrives.
 */
export function AdminSkeleton({ variant = 'table' }: { variant?: 'overview' | 'table' | 'centered' }) {
  if (variant === 'centered') {
    return (
      <main
        aria-busy="true"
        aria-label="Loading"
        className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12 sm:max-w-lg"
      >
        <div aria-hidden className="flex items-end gap-4">
          <Skeleton className="h-14 w-14 shrink-0 rounded-[10px]" />
          <div className="space-y-2 pb-1">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-5 w-28" />
          </div>
        </div>
        <Skeleton className="mt-5 h-11 w-64 max-w-full" />
        <Skeleton className="mt-3 h-4 w-80 max-w-full" />
        <div aria-hidden className="admin-glass relative mt-7 space-y-4 overflow-hidden p-6 sm:p-8">
          <span className="admin-airmail absolute inset-x-0 top-0 h-1.5" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-full" />
        </div>
        <span className="sr-only" role="status">
          Loading…
        </span>
      </main>
    );
  }

  return (
    <div aria-busy="true" aria-label="Loading" className="min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      {/* Dark sidebar skeleton (desktop) */}
      <aside
        aria-hidden
        className="admin-sidebar sticky top-0 hidden h-dvh flex-col gap-7 px-5 py-6 lg:flex"
      >
        <span className="admin-airmail absolute inset-x-0 top-0 h-1.5" />
        <div className="flex items-center gap-3.5">
          <Skeleton className="admin-skeleton-dark h-12 w-12 shrink-0 rounded-[10px]" />
          <div className="space-y-2">
            <Skeleton className="admin-skeleton-dark h-3 w-32" />
            <Skeleton className="admin-skeleton-dark h-6 w-24" />
          </div>
        </div>
        <div className="space-y-1.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="admin-skeleton-dark h-10 w-full rounded-full" />
          ))}
        </div>
        <div className="mt-auto border-t border-cream/15 pt-4">
          <Skeleton className="admin-skeleton-dark h-4 w-40" />
          <Skeleton className="admin-skeleton-dark mt-3 h-8 w-24 rounded-full" />
        </div>
      </aside>

      <div className="min-w-0">
        {/* Dark top bar skeleton (tablet + mobile) */}
        <header aria-hidden className="admin-sidebar relative lg:hidden">
          <span className="admin-airmail absolute inset-x-0 top-0 h-1.5" />
          <div className="mx-auto flex w-full max-w-7xl items-center gap-3.5 px-4 pb-3 pt-5 sm:px-6">
            <Skeleton className="admin-skeleton-dark h-12 w-12 shrink-0 rounded-[10px]" />
            <div className="mr-auto space-y-2">
              <Skeleton className="admin-skeleton-dark h-3 w-32" />
              <Skeleton className="admin-skeleton-dark h-6 w-24" />
            </div>
            <Skeleton className="admin-skeleton-dark h-8 w-24 rounded-full" />
          </div>
          <div className="mx-auto flex w-full max-w-7xl gap-2 overflow-hidden px-4 pb-4 sm:px-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="admin-skeleton-dark h-9 w-28 shrink-0 rounded-full" />
            ))}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
          <div aria-hidden>
            <Skeleton className="h-3 w-44" />
            <Skeleton className="mt-2.5 h-11 w-56 max-w-full" />
            <Skeleton className="mt-3 h-4 w-80 max-w-full" />
            <div className="mt-5 flex items-center gap-3">
              <span className="admin-airmail h-1.5 w-24 shrink-0 rounded-full" />
              <span className="h-px flex-1 bg-gradient-to-r from-gold-bright/70 via-gold-bright/30 to-transparent" />
            </div>
          </div>
          {variant === 'overview' ? (
            <div aria-hidden className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="admin-glass relative overflow-hidden p-5 pt-6">
                  <span className="admin-airmail absolute inset-x-0 top-0 h-1.5" />
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="mt-3 h-10 w-20" />
                  <Skeleton className="mt-3 h-3 w-28" />
                </div>
              ))}
            </div>
          ) : (
            <div aria-hidden className="mt-7 space-y-4">
              <Skeleton className="admin-glass h-[5.5rem] w-full" />
              <div className="admin-glass space-y-2 p-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            </div>
          )}
          <span className="sr-only" role="status">
            Loading…
          </span>
        </main>
      </div>
    </div>
  );
}
