'use client';

import { useState } from 'react';
import { Cake, Lock } from 'lucide-react';
import { Button, Card, LinkButton, Notice, PageShell } from '@/components/ui';
import { useAuth } from '@/components/useAuth';

/* Birthdays is LOCKED / Coming Soon: sealed envelope, no write CTA. */
const airmail = 'pointer-events-none absolute inset-x-0 top-0 h-[9px] bg-[repeating-linear-gradient(115deg,#5a0f1e_0_18px,#f3e3bd_18px_30px,#c69c4a_30px_48px,#f3e3bd_48px_60px)]';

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
    <PageShell eyebrow="Birthdays" title="Coming soon" subtitle="Birthday letters are not available yet. We will let you know.">
      <Card className="relative overflow-hidden text-center">
        <span aria-hidden className={airmail} />
        <div className="relative px-1 py-8 sm:px-6 lg:py-12">
          {/* Sealed, locked envelope */}
          <div
            aria-hidden
            className="relative mx-auto aspect-[1.62] w-full max-w-md -rotate-1 overflow-hidden rounded-[4px] bg-[linear-gradient(155deg,#f6e7c2,#ecd7a8_55%,#e6cf9c)] shadow-[0_28px_55px_rgba(122,74,40,.28)]"
          >
            <svg className="absolute inset-0 h-full w-full" viewBox="0 0 600 370" preserveAspectRatio="none">
              <polygon points="0,0 600,0 300,205" fill="#f1deb2" />
              <polygon points="0,370 300,190 600,370" fill="#e9d29e" opacity=".65" />
              <path d="M0 0 L300 205 L600 0 M0 370 L300 190 L600 370" stroke="#b98d4a" strokeWidth="2" fill="none" opacity=".75" />
            </svg>
            <span className="absolute right-[4%] top-[7%] grid h-14 w-11 rotate-2 place-items-center border-[3px] border-dashed border-[#fff6e8] bg-[#5a0f1e] text-[#e8c678] shadow">
              <Cake size={22} />
            </span>
            <span className="absolute left-1/2 top-[54%] grid h-[76px] w-[76px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#8a2438,#5a0f1e_62%,#430b17)] text-[#e8c678] shadow-[0_10px_24px_rgba(90,15,30,.35)] ring-1 ring-[#e8c678]/60">
              <Lock size={30} />
            </span>
            <span className="absolute bottom-[7%] left-[7%] -rotate-2 [font-family:var(--font-caveat)] text-2xl font-semibold text-[#2a1210] sm:text-3xl">
              not yet — still sealed
            </span>
            <span className="absolute inset-x-0 bottom-0 h-[9px] bg-[repeating-linear-gradient(115deg,#5a0f1e_0_18px,#f3e3bd_18px_30px,#c69c4a_30px_48px,#f3e3bd_48px_60px)]" />
          </div>
          <p className="mt-8 text-[11px] font-bold uppercase tracking-[0.22em] text-[#8a6a1f]">
            Birthdays · Locked
          </p>
          <h2 className="mt-2 flex items-center justify-center gap-2 font-serif text-3xl font-bold text-[#2a0d12] lg:text-4xl">
            Coming soon <Lock size={24} className="text-[#5a0f1e]" aria-hidden />
          </h2>
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#5a0f1e]/30 bg-white/60 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#5a0f1e] backdrop-blur">
            <Lock size={12} aria-hidden /> Not available yet
          </span>
          <p className="mx-auto mt-4 max-w-md leading-relaxed text-[#6b5750]">
            Birthday letters are locked while we finish building them. This section will
            unlock here when it is ready. End-of-year letters work fully today.
          </p>
          {error ? <div className="mx-auto mt-5 max-w-md text-left"><Notice kind="error">{error}</Notice></div> : null}
          {done ? (
            <div className="mx-auto mt-5 max-w-md text-left">
              <Notice kind="success">
                Noted on this device. Birthdays will unlock right here when it is ready — check back soon.
              </Notice>
            </div>
          ) : user ? (
            <Button type="button" variant="secondary" size="lg" disabled={busy}
              onClick={registerInterest} className="mt-6 font-bold active:scale-[.98]">
              {busy ? 'Saving…' : 'Notify me when Birthdays unlocks'}
            </Button>
          ) : (
            <div className="mt-6">
              <LinkButton href="/signup?next=/birthdays" variant="secondary" size="lg" className="font-bold active:scale-[.98]">
                Create an account to be notified
              </LinkButton>
            </div>
          )}
        </div>
      </Card>
    </PageShell>
  );
}
