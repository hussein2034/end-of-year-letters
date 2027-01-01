'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, Field, Notice, PageShell, PasswordField, Spinner } from '@/components/ui';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { friendlyError, safeNext } from '@/lib/helpers';
import { getUser } from '@/lib/letters';

/* Figma 'Web Screen (Responsive)' auth: heading + glass form card. */
const eyebrow = 'text-xs font-bold uppercase tracking-[0.14em] text-[#73530f]';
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
      className="figma-envelope aspect-[1.55] w-full">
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
        <aside className="relative hidden lg:block"><div className="rounded-[24px] bg-[#efdcc0]/70 p-10"><div className="-rotate-2"><EnvelopeArt label={panelLabel} /></div></div><p className="mt-6 font-serif text-xl font-bold text-[#2a0d12]">{panelHeading}</p><p className="mt-1 text-[15px] text-[#65524e]">{panelNote}</p></aside>
        <section className="mx-auto w-full max-w-xl">
          <p className={eyebrow}>{eyebrowText}</p>
          <h1 className="mt-3 font-serif text-[36px] font-bold leading-[1.15] text-[#2a0d12]">{heading}</h1>
          <p className="mt-2 text-[15px] text-[#65524e]">{sub}</p>
          <div className="mt-6 lg:mt-8">{children}</div>
        </section>
      </div>
    </PageShell>
  );
}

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
    <Card className="relative overflow-hidden">
      <span aria-hidden className={airmail} />
      <StampMark />
      <form onSubmit={submit} className="space-y-4 pt-3">
        {!isSupabaseConfigured ? (
          <Notice kind="warn">Supabase env vars are not set, so sign-in cannot work yet.</Notice>
        ) : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
        <Field label="Email" type="email" required autoComplete="email" value={email}
          onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <PasswordField label="Password" required autoComplete="current-password" value={password}
          onChange={(e) => setPassword(e.target.value)} placeholder="Your password" />
        <Button type="submit" size="lg" disabled={busy} className="w-full font-bold active:scale-[.98]">
          {busy ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <Link href="/forgot" className={linkCls}>Forgot password?</Link>
        <Link href={`/signup?next=${encodeURIComponent(next)}`} className={linkCls}>
          Create an account
        </Link>
      </div>
      <p className="mt-5 -rotate-1 text-center [font-family:var(--font-caveat)] text-xl font-semibold text-[#8a6a1f]">
        sealed with care
      </p>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <AuthLayout
      eyebrowText="Welcome back"
      heading="Sign in to Letters"
      sub="Continue writing where you left off."
      panelHeading={<>Some words<br />deserve a letter.</>}
      panelLabel="sealed for you"
      panelNote="your desk is waiting…"
    >
      <Suspense fallback={<Spinner />}>
        <LoginForm />
      </Suspense>
    </AuthLayout>
  );
}
