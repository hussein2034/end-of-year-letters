'use client';

import { Button, Card, Notice } from '@letters/ui';

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-burgundy">End-of-Year Letters</p>
      <h1 className="mt-1 font-serif text-3xl font-bold text-burgundy-dark">Something went wrong</h1>
      <Card className="mt-6">
        <Notice kind="error" title="This admin page could not load">
          <p>Try again in a moment. If it keeps failing, check the Supabase setup and the deployment logs.</p>
          {error.digest ? (
            <p className="mt-2 font-mono text-xs text-stone-500">Reference: {error.digest}</p>
          ) : null}
        </Notice>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={reset}>Try again</Button>
          <Button variant="secondary" onClick={() => window.location.assign('/')}>
            Back to overview
          </Button>
        </div>
      </Card>
    </main>
  );
}
