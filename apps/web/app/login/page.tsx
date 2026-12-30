'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, Field, Notice, PageShell, PasswordField, Spinner } from '@/components/ui';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { friendlyError, safeNext } from '@/lib/helpers';
import { getUser } from '@/lib/letters';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'), '/letters');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get('error'));
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    (async () => {
      const user = await getUser(createClient());
      if (user) router.replace(next);
      else setChecking(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().auth.signInWithPassword({
      email: email.trim(), password,
    });
    setBusy(false);
    if (err) { setError(friendlyError(err)); return; }
    router.replace(next);
    router.refresh();
  }

  if (checking) return <Spinner label="Checking your session…" />;

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4">
        {!isSupabaseConfigured ? (
          <Notice kind="warn">Supabase env vars are not set, so sign-in cannot work yet.</Notice>
        ) : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
        <Field label="Email" type="email" required autoComplete="email" value={email}
          onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <PasswordField label="Password" required autoComplete="current-password" value={password}
          onChange={(e) => setPassword(e.target.value)} placeholder="Your password" />
        <Button type="submit" disabled={busy} className="w-full py-3">
          {busy ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
      <div className="mt-5 flex items-center justify-between text-sm">
        <Link href="/forgot" className="font-medium text-burgundy underline">Forgot password?</Link>
        <Link href={`/signup?next=${encodeURIComponent(next)}`} className="font-medium text-burgundy underline">
          Create an account
        </Link>
      </div>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <PageShell size="narrow" title="Welcome back" subtitle="Log in to write, send and read your letters.">
      <Suspense fallback={<Spinner />}>
        <LoginForm />
      </Suspense>
    </PageShell>
  );
}
