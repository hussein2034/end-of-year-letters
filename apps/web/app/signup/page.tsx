'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, Field, Notice, PageShell, PasswordField, Spinner } from '@/components/ui';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { friendlyError, safeNext } from '@/lib/helpers';
import { ensureProfile } from '@/lib/letters';

function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'), '/profile');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setBusy(true);
    const sb = createClient();
    const { data, error: err } = await sb.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: name.trim() || null },
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    if (err) { setBusy(false); setError(friendlyError(err)); return; }
    if (data?.session && data?.user) {
      await ensureProfile(sb, data.user).catch(() => undefined);
      setBusy(false);
      router.replace(next);
      router.refresh();
      return;
    }
    setBusy(false);
    setSent(true);
  }

  if (sent) {
    return (
      <Card>
        <Notice kind="success">
          Account created. We sent a confirmation link to <strong>{email}</strong> — tap it to
          finish signing up, then claim your username so people can send you letters direct.
        </Notice>
        <p className="mt-4 text-sm text-stone-600">
          No email after a few minutes? Check spam, or{' '}
          <Link href="/login" className="font-medium text-burgundy underline">try logging in</Link>.
        </p>
      </Card>
    );
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4">
        {!isSupabaseConfigured ? (
          <Notice kind="warn">Supabase env vars are not set, so sign-up cannot work yet.</Notice>
        ) : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
        <Field label="Your name" autoComplete="name" value={name}
          onChange={(e) => setName(e.target.value)} placeholder="How recipients see you" />
        <Field label="Email" type="email" required autoComplete="email" value={email}
          onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <PasswordField label="Password" required autoComplete="new-password" value={password}
          onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters"
          hint="Use the eye icon to check what you typed." />
        <PasswordField label="Confirm password" required autoComplete="new-password" value={confirm}
          onChange={(e) => setConfirm(e.target.value)} placeholder="Type it again" />
        <Button type="submit" disabled={busy} className="w-full py-3">
          {busy ? 'Creating your account…' : 'Create account'}
        </Button>
      </form>
      <p className="mt-5 text-center text-sm">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-burgundy underline">Log in</Link>
      </p>
    </Card>
  );
}

export default function SignupPage() {
  return (
    <PageShell size="narrow" title="Create your account" subtitle="Free. Claim a username and start sending sealed letters.">
      <Suspense fallback={<Spinner />}>
        <SignupForm />
      </Suspense>
    </PageShell>
  );
}
