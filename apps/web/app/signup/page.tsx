'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, Field, Notice, PageShell, PasswordField, Spinner } from '@/components/ui';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { friendlyError, safeNext } from '@/lib/helpers';
import { ensureProfile } from '@/lib/letters';

/* PDF motifs: gold eyebrow, airmail stripe, stamp, envelope + wax seal. */
const eyebrow = 'text-[11px] font-bold uppercase tracking-[0.22em] text-[#8a6a1f]';
const linkCls =
  'font-bold text-[#5a0f1e] underline decoration-[#c69c4a] decoration-2 underline-offset-4 transition hover:text-[#430b17]';
const airmail =
  'pointer-events-none absolute inset-x-0 top-0 h-[9px] bg-[repeating-linear-gradient(115deg,#5a0f1e_0_18px,#f3e3bd_18px_30px,#c69c4a_30px_48px,#f3e3bd_48px_60px)]';

function Seal({ size = 76 }: { size?: number }) {
  return (
    <span aria-hidden
      className="grid place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#8a2438,#5a0f1e_62%,#430b17)] text-[#e8c678] shadow-[0_10px_24px_rgba(90,15,30,.35)] ring-1 ring-[#e8c678]/60"
      style={{ width: size, height: size }}>
      <svg width={size * 0.48} height={size * 0.48} viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 1l2.2 8.8L23 12l-8.8 2.2L12 23l-2.2-8.8L1 12l8.8-2.2z" />
      </svg>
    </span>
  );
}

function EnvelopeArt({ label }: { label: string }) {
  return (
    <div aria-hidden
      className="relative aspect-[1.62] w-full -rotate-2 overflow-hidden rounded-[4px] bg-[linear-gradient(155deg,#f6e7c2,#ecd7a8_55%,#e6cf9c)] shadow-[0_28px_55px_rgba(0,0,0,.35)]">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 600 370" preserveAspectRatio="none">
        <polygon points="0,0 600,0 300,205" fill="#f1deb2" />
        <polygon points="0,370 300,190 600,370" fill="#e9d29e" opacity=".65" />
        <path d="M0 0 L300 205 L600 0 M0 370 L300 190 L600 370" stroke="#b98d4a" strokeWidth="2" fill="none" opacity=".75" />
      </svg>
      <span className="absolute right-[13%] top-[10%] h-16 w-16 rounded-full border border-[#8a6a4a]/45" />
      <span className="absolute right-[9%] top-[16%] h-12 w-12 rounded-full border border-[#8a6a4a]/35" />
      <span className="absolute right-[4%] top-[7%] grid h-16 w-[52px] rotate-2 place-items-center border-[3px] border-dashed border-[#fff6e8] bg-[#5a0f1e] font-serif text-2xl text-[#e8c678] shadow">L</span>
      <span className="absolute left-1/2 top-[54%] -translate-x-1/2 -translate-y-1/2"><Seal /></span>
      <span className="absolute bottom-[7%] left-[7%] -rotate-2 [font-family:var(--font-caveat)] text-[clamp(20px,2.4vw,32px)] font-semibold text-[#2a1210]">{label}</span>
      <span className="absolute inset-x-0 bottom-0 h-[9px] bg-[repeating-linear-gradient(115deg,#5a0f1e_0_18px,#f3e3bd_18px_30px,#c69c4a_30px_48px,#f3e3bd_48px_60px)]" />
    </div>
  );
}

function StampMark() {
  return (
    <span aria-hidden
      className="pointer-events-none absolute right-5 top-5 grid h-12 w-10 rotate-3 place-items-center border-[3px] border-dashed border-[#fff6e8] bg-[#5a0f1e] font-serif text-lg text-[#e8c678] shadow">
      L
    </span>
  );
}

/** Desktop (PDF pp74-77): burgundy envelope panel beside the glass form card.
 *  Mobile 375: gold eyebrow + Playfair header above the card. */
function AuthLayout({ eyebrowText, heading, sub, panelHeading, panelLabel, panelNote, children }: {
  eyebrowText: string; heading: string; sub: string;
  panelHeading: React.ReactNode; panelLabel: string; panelNote: string;
  children: React.ReactNode;
}) {
  return (
    <PageShell size="wide">
      <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
        <aside className="relative hidden overflow-hidden rounded-[26px] bg-[radial-gradient(120%_130%_at_20%_0%,#7a1a2e,#4a0c1c_62%,#380816)] p-10 shadow-[0_24px_55px_rgba(90,15,30,.30)] lg:block xl:p-12">
          <p className={`${eyebrow} text-[#e8c678]`}>Letters · By post, sealed</p>
          <p className="mt-3 font-serif text-4xl font-bold leading-tight text-[#fdf3e3]">{panelHeading}</p>
          <div className="mt-10"><EnvelopeArt label={panelLabel} /></div>
          <p className="mt-8 -rotate-1 [font-family:var(--font-caveat)] text-2xl font-semibold text-[#f3e3bd]">{panelNote}</p>
        </aside>
        <section className="mx-auto w-full max-w-xl">
          <p className={eyebrow}>{eyebrowText}</p>
          <h1 className="mt-3 font-serif text-4xl font-bold leading-[1.05] tracking-[-0.01em] text-[#2a0d12] lg:text-5xl">{heading}</h1>
          <p className="mt-3 text-[#6b5750] lg:text-lg">{sub}</p>
          <div className="mt-6 lg:mt-8">{children}</div>
        </section>
      </div>
    </PageShell>
  );
}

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
      <Card className="relative overflow-hidden">
        <span aria-hidden className={airmail} />
        <StampMark />
        <div className="pt-3">
        <Notice kind="success">
          Account created. We sent a confirmation link to <strong>{email}</strong> — tap it to
          finish signing up, then claim your username so people can send you letters direct.
        </Notice>
        <p className="mt-4 text-sm text-[#6b5750]">
          No email after a few minutes? Check spam, or{' '}
          <Link href="/login" className={linkCls}>try logging in</Link>.
        </p>
        <p className="mt-5 -rotate-1 text-center [font-family:var(--font-caveat)] text-xl font-semibold text-[#8a6a1f]">
          check your postbox
        </p>
        </div>
      </Card>
    );
  }

  return (
    <Card className="relative overflow-hidden">
      <span aria-hidden className={airmail} />
      <StampMark />
      <form onSubmit={submit} className="space-y-4 pt-3">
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
        <Button type="submit" size="lg" disabled={busy} className="w-full font-bold active:scale-[.98]">
          {busy ? 'Creating your account…' : 'Create account'}
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-[#6b5750]">
        Already have an account?{' '}
        <Link href="/login" className={linkCls}>Log in</Link>
      </p>
    </Card>
  );
}

export default function SignupPage() {
  return (
    <AuthLayout
      eyebrowText="Letters · Join free"
      heading="Create your account"
      sub="Free. Claim a username and start sending sealed letters."
      panelHeading={<>Say the thing<br />before the year ends.</>}
      panelLabel="for someone you love"
      panelNote="your first envelope is free…"
    >
      <Suspense fallback={<Spinner />}>
        <SignupForm />
      </Suspense>
    </AuthLayout>
  );
}
