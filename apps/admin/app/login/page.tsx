'use client';

import { Suspense, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Mail } from 'lucide-react';
import { Button, Card, Field, Notice, PasswordField, Skeleton } from '@letters/ui';
import { createClient } from '@/lib/supabase/client';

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
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Check the Supabase environment settings.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-burgundy text-gold shadow-sm">
          <Mail size={20} aria-hidden />
        </span>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-burgundy">End-of-Year Letters</p>
      </div>
      <h1 className="mt-4 font-serif text-4xl font-bold text-burgundy-dark">Admin sign in</h1>
      <p className="mt-2 text-sm leading-6 text-stone-600">
        Access is verified on the server against the <code>user_roles</code> admin role after sign-in.
      </p>
      <Card padding="lg" className="mt-6">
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
            <Notice kind="error" title="Sign-in failed">
              {error}
            </Notice>
          ) : null}
          <Button type="submit" size="lg" fullWidth loading={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </Card>
    </main>
  );
}

function LoginFallback() {
  return (
    <main aria-busy="true" aria-label="Loading sign-in form" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-3 h-10 w-56" />
      <div className="mt-6 space-y-4 rounded-3xl border border-[#ecdfc2] bg-white/85 p-6">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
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
