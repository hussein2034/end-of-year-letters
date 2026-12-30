'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Field, Notice, PasswordField, Skeleton } from '@letters/ui';
import { AdminCentered } from '@/components/AdminCentered';
import { createClient } from '@/lib/supabase/client';
import { isPreviewSampleMode } from '@/lib/sample-data';

function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') && raw !== '/login' ? raw : '/';
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Already signed in (e.g. session restored): skip the form. The target
  // page's guard still decides admin vs /denied.
  useEffect(() => {
    if (isPreviewSampleMode()) {
      router.replace(safeNext(searchParams.get('next')));
      return;
    }
    let cancelled = false;
    let client;
    try {
      client = createClient();
    } catch {
      return;
    }
    client.auth
      .getUser()
      .then(({ data: { user } }) => {
        if (!cancelled && user) router.replace(safeNext(searchParams.get('next')));
      })
      .catch(() => {
        // Env missing etc.: stay on the form; submit surfaces the error.
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error: signInError } = await createClient().auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(signInError.message);
        return;
      }
      router.replace(safeNext(searchParams.get('next')));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Check the Supabase environment settings.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminCentered
      title="Admin sign in"
      intro={
        <p>
          Access is checked against the{' '}
          <code className="rounded-full bg-burgundy/5 px-1.5 py-0.5 font-mono text-xs text-burgundy">user_roles</code>{' '}
          admin role after sign-in, and every query is bound by database row-level security.
        </p>
      }
    >
        <form onSubmit={onSubmit} className="space-y-4">
          <Field
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <PasswordField
            id="password"
            label="Password"
            autoComplete="current-password"
            required
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error ? (
            <Notice kind="error" title="Sign-in failed" className="admin-notice-error rounded-[20px]">
              {error}
            </Notice>
          ) : null}
          <Button type="submit" size="lg" fullWidth loading={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
    </AdminCentered>
  );
}

function LoginFallback() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading sign-in form"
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

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginForm />
    </Suspense>
  );
}
