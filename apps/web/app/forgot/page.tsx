'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Card, Field, Notice, PageShell } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import { friendlyError } from '@/lib/helpers';

export default function ForgotPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const sb = createClient();
    const { error: err } = await sb.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset`,
    });
    setBusy(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    setSent(true);
  }

  return (
    <PageShell size="narrow" title="Forgot your password?" subtitle="We will email you a link to set a new one.">
      <Card>
        {sent ? (
          <Notice kind="success">
            If an account exists for <strong>{email}</strong>, a reset link is on its way.
            The link expires soon, so use it promptly. Note: reset emails need a verified
            sending domain on the Supabase project — if nothing arrives, contact the developer.
          </Notice>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {error ? <Notice kind="error">{error}</Notice> : null}
            <Field
              label="Email" type="email" required autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
            />
            <Button type="submit" disabled={busy} className="w-full py-3">
              {busy ? 'Sending…' : 'Send reset link'}
            </Button>
          </form>
        )}
        <p className="mt-5 text-center text-sm">
          Remembered it?{' '}
          <Link href="/login" className="font-medium text-burgundy underline">Back to log in</Link>
        </p>
      </Card>
    </PageShell>
  );
}
