'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Card, Notice, PageShell, PasswordField, Spinner } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import { friendlyError } from '@/lib/helpers';
import { getUser } from '@/lib/letters';

export default function ResetPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      // The reset link lands via /auth/callback (PKCE) or with hash tokens
      // that the browser client picks up automatically; give it a beat.
      const sb = createClient();
      let user = await getUser(sb);
      if (!user) {
        await new Promise((r) => setTimeout(r, 600));
        user = await getUser(sb);
      }
      setHasSession(Boolean(user));
      setChecking(false);
    })();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    if (password !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    const { error: err } = await createClient().auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    setDone(true);
    setTimeout(() => router.replace('/letters'), 1200);
  }

  return (
    <PageShell size="narrow" title="Set a new password" subtitle="Choose something you will remember this time.">
      {checking ? (
        <Spinner label="Verifying your reset link…" />
      ) : done ? (
        <Card><Notice kind="success">Password updated. Taking you to your letters…</Notice></Card>
      ) : !hasSession ? (
        <Card>
          <Notice kind="error">
            This reset link is invalid or has expired, or you opened this page directly.
          </Notice>
          <p className="mt-4 text-sm">
            <Link href="/forgot" className="font-medium text-burgundy underline">
              Request a new reset link
            </Link>{' '}
            or{' '}
            <Link href="/login" className="font-medium text-burgundy underline">log in</Link>.
          </p>
        </Card>
      ) : (
        <Card>
          <form onSubmit={submit} className="space-y-4">
            {error ? <Notice kind="error">{error}</Notice> : null}
            <PasswordField
              label="New password" required autoComplete="new-password" value={password}
              onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters"
            />
            <PasswordField
              label="Confirm new password" required autoComplete="new-password" value={confirm}
              onChange={(e) => setConfirm(e.target.value)} placeholder="Type it again"
            />
            <Button type="submit" disabled={busy} className="w-full py-3">
              {busy ? 'Saving…' : 'Save new password'}
            </Button>
          </form>
        </Card>
      )}
    </PageShell>
  );
}
