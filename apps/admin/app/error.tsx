'use client';

import { Button, Notice } from '@letters/ui';
import { AdminCentered } from '@/components/AdminCentered';

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <AdminCentered title="Something went wrong">
        <Notice kind="error" title="This admin page could not load" className="admin-notice-error rounded-[20px]">
          <p>Try again in a moment. If it keeps failing, check the Supabase setup and the deployment logs.</p>
          {error.digest ? (
            <p className="mt-2 font-mono text-xs text-ink-mute">Reference: {error.digest}</p>
          ) : null}
        </Notice>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={reset}>Try again</Button>
          <Button variant="secondary" onClick={() => window.location.assign('/')}>
            Back to overview
          </Button>
        </div>
    </AdminCentered>
  );
}
