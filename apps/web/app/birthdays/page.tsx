'use client';

import { useState } from 'react';
import { Cake, Lock } from 'lucide-react';
import { Button, Card, LinkButton, Notice, PageShell } from '@/components/ui';
import { useAuth } from '@/components/useAuth';

export default function BirthdaysPage() {
  const { user } = useAuth(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function registerInterest() {
    if (!user) return;
    setBusy(true); setError(null);
    // Clients cannot insert notifications (server/RPC only), so interest is
    // remembered on this device until a server endpoint exists.
    try {
      localStorage.setItem('letters-birthday-interest', user.id);
      setDone(true);
    } catch {
      setError('Could not save that on this device. Check back here — Birthdays will unlock on this page.');
    }
    setBusy(false);
  }

  return (
    <PageShell title="Birthdays" subtitle="A new way to celebrate the people you love.">
      <Card className="relative overflow-hidden py-12 text-center">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent to-burgundy/5" />
        <div className="relative">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-stone-200 text-stone-500">
            <Cake size={36} />
          </div>
          <h2 className="mt-5 flex items-center justify-center gap-2 font-serif text-3xl font-bold text-stone-600">
            Coming soon <Lock size={22} />
          </h2>
          <p className="mx-auto mt-3 max-w-md text-stone-500">
            Birthday letters are locked while we finish building them — cakes, countdowns and
            all. This section will unlock here when it is ready. End-of-year letters work
            fully today.
          </p>
          {error ? <div className="mx-auto mt-5 max-w-md text-left"><Notice kind="error">{error}</Notice></div> : null}
          {done ? (
            <div className="mx-auto mt-5 max-w-md text-left">
              <Notice kind="success">
                Noted on this device. Birthdays will unlock right here when it is ready — check back soon.
              </Notice>
            </div>
          ) : user ? (
            <Button type="button" variant="secondary" disabled={busy}
              onClick={registerInterest} className="mt-6">
              {busy ? 'Saving…' : 'Notify me when Birthdays unlocks'}
            </Button>
          ) : (
            <div className="mt-6">
              <LinkButton href="/signup?next=/birthdays" variant="secondary">
                Create an account to be notified
              </LinkButton>
            </div>
          )}
          <div className="mt-6">
            <LinkButton href="/write">Write a letter instead</LinkButton>
          </div>
        </div>
      </Card>
    </PageShell>
  );
}
