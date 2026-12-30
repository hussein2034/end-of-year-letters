import { Skeleton } from '@letters/ui';

/**
 * Loading placeholder mirroring the AdminShell frame (sidebar on desktop,
 * stacked on mobile) so content does not jump when data arrives.
 */
export function AdminSkeleton({ variant = 'table' }: { variant?: 'overview' | 'table' | 'centered' }) {
  if (variant === 'centered') {
    return (
      <main aria-busy="true" aria-label="Loading" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-3 h-9 w-56" />
        <div className="mt-6 space-y-4 rounded-3xl border border-[#ecdfc2] bg-white/85 p-6">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full rounded-full" />
        </div>
        <span className="sr-only" role="status">
          Loading…
        </span>
      </main>
    );
  }

  return (
    <div aria-busy="true" aria-label="Loading" className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside aria-hidden className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-[#ecdfc2] bg-white/60 px-5 py-6 lg:flex">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-2xl" />
          <div className="space-y-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-5 w-16" />
          </div>
        </div>
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-full" />
          ))}
        </div>
      </aside>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <Skeleton className="h-10 w-52" />
        <Skeleton className="mt-3 h-4 w-80 max-w-full" />
        <div aria-hidden className="mt-4 h-px bg-gradient-to-r from-gold/70 via-gold/30 to-transparent" />
        {variant === 'overview' ? (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="rounded-3xl border border-[#ecdfc2] bg-white/85 p-5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="mt-3 h-10 w-20" />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-12 w-full rounded-2xl" />
            <div className="space-y-2 rounded-3xl border border-[#ecdfc2] bg-white/85 p-4">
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
  );
}
