'use client';
/* Home — Figma 'Web Screen (Responsive)': Desktop · Home (signed in),
   Web · Landing (signed out), Mobile · Home / Landing. UI only. */
import Link from 'next/link';
import { Lock, Mail } from 'lucide-react';
import { useAuth } from '@/components/useAuth';
import ThemeToggle from '@/components/ThemeToggle';

const eyebrow = 'text-xs font-bold uppercase tracking-[0.14em] text-[#73530f]';
const btn = 'pressable inline-flex min-h-[46px] items-center justify-center rounded-full bg-[#5a0f1e] px-7 py-3 text-[15px] font-bold text-white shadow-[0_14px_30px_rgba(90,15,30,.28)] transition hover:bg-[#430b17]';
const btnGhost = 'pressable inline-flex min-h-[46px] items-center justify-center rounded-full border border-[#c69c4a]/40 bg-white/80 px-6 py-3 text-[15px] font-bold text-[#5a0f1e] shadow backdrop-blur transition hover:bg-white';
const pill = 'pressable inline-flex items-center justify-center rounded-full border border-[#c69c4a]/40 bg-white/80 px-5 py-2.5 text-[15px] font-bold text-[#5a0f1e] shadow backdrop-blur transition hover:bg-white';

function EnvelopeArt({ label = 'for you, sealed with love', className = '' }: { label?: string; className?: string }) {
  return (
    <div aria-hidden className={`figma-envelope aspect-[1.55] w-full ${className}`}>
      <span className="absolute right-[7%] top-[16%] grid h-16 w-14 place-items-center rounded-md bg-[#5a0f1e] text-[#f3e3bd] shadow">
        <Mail size={22} />
      </span>
      <span className="absolute left-1/2 top-[52%] grid h-[76px] w-[76px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#5a0f1e] font-serif text-[28px] font-bold text-[#f3e3bd] shadow-[0_16px_34px_rgba(90,15,30,.35)]">L</span>
      <span className="absolute bottom-[8%] left-[8%] -rotate-2 [font-family:var(--font-caveat)] text-[clamp(20px,2vw,28px)] font-semibold text-[#2a1210]">{label}</span>
    </div>
  );
}

function Landing() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-[1200px] px-6 pb-16 pt-6 sm:px-8 lg:px-0 lg:pb-20 lg:pt-16">
      {/* Landing header only — no bottom bar / dashboard nav when signed out. */}
      <div className="flex items-center justify-between lg:hidden">
        <span className="font-serif text-[28px] font-bold text-[#2a0d12]">Letters</span>
        <ThemeToggle labelled />
      </div>
      <section className="mt-10 grid items-center gap-10 lg:mt-16 lg:grid-cols-2 lg:gap-16">
        <div>
          <p className={eyebrow}>A little closer, by letter</p>
          <h1 className="mt-4 font-serif text-[40px] font-bold leading-[1.15] text-[#2a0d12] lg:text-[44px]">
            Some words belong<br />in a letter.
          </h1>
          <p className="mt-4 max-w-md text-[15px] text-[#65524e]">
            Write a note, tuck in a memory, and send it sealed. All they need is the link.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/signup" className={btn}>Sign up</Link>
            <Link href="/login" className={btnGhost}>Log in</Link>
          </div>
        </div>
        <div className="rounded-[24px] bg-[#efdcc0]/70 p-6 sm:p-10">
          <div className="-rotate-2"><EnvelopeArt /></div>
        </div>
      </section>
      <section aria-label="How it works" className="glass-card mt-12 grid gap-8 p-7 sm:grid-cols-3 lg:mt-16 lg:p-9">
        {[
          ['01', 'Write it', 'Give your words a place of their own.'],
          ['02', 'Seal it', 'Add photos and choose how it opens.'],
          ['03', 'Share it', 'Send one link. A reply can come right back.'],
        ].map(([n, t, d]) => (
          <div key={n}>
            <p className="text-xs font-bold text-[#73530f]">{n}</p>
            <h2 className="mt-2 font-serif text-xl font-bold text-[#2a0d12]">{t}</h2>
            <p className="mt-1.5 text-[15px] text-[#65524e]">{d}</p>
          </div>
        ))}
      </section>
    </main>
  );
}

export default function Home() {
  const { user, profile, loading } = useAuth(false);
  if (!loading && !user) return <Landing />;
  const initial = ((profile?.display_name || user?.email || 'H')[0] || 'H').toUpperCase();
  return (
    <main id="main-content" className="mx-auto w-full max-w-[1200px] px-6 pb-32 pt-6 sm:px-8 lg:px-0 lg:pb-20 lg:pt-8">
      <div className="flex items-center justify-between lg:hidden">
        <span className="font-serif text-[28px] font-bold text-[#2a0d12]">Letters</span>
        <span className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/profile" aria-label="Profile" className="grid h-12 w-12 place-items-center rounded-full bg-[#5a0f1e] font-bold text-white shadow">{initial}</Link>
        </span>
      </div>

      <header className="mt-8 lg:mt-2">
        <p className={eyebrow}>Your desk</p>
        <h1 className="mt-3 font-serif text-[40px] font-bold leading-[1.15] text-[#2a0d12] lg:text-[36px]">
          Some words deserve a letter.
        </h1>
        <p className="mt-3 text-[15px] text-[#65524e]">
          Pick up a draft or start a new letter. Add photos, seal it, and share a link.
        </p>
      </header>

      <div className="mt-8 lg:hidden"><EnvelopeArt label="for you" /></div>

      <section className="mt-8 grid items-start gap-6 lg:mt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div className="grid gap-6">
          <div className="glass-card p-7 lg:p-8">
            <h2 className="font-serif text-xl font-bold text-[#2a0d12]">Continue writing</h2>
            <p className="mt-2 text-[15px] text-[#65524e]">Your draft is waiting on your desk.</p>
            <Link href="/write" className={`${btn} mt-6 min-w-[170px]`}>Continue</Link>
          </div>
          <div className="glass-card p-7 lg:p-8">
            <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-[#2a0d12]">
              Birthdays — Coming Soon
              <span className="inline-flex items-center gap-1 rounded-full border border-[#5a0f1e]/30 bg-white/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#5a0f1e]">
                <Lock size={11} aria-hidden /> Locked
              </span>
            </h2>
            <p className="mt-2 text-[15px] text-[#65524e]">Locked for now, not available yet.</p>
            <Link href="/birthdays" className={`${btnGhost} mt-5`}>See Birthdays</Link>
          </div>
        </div>
        <div className="hidden pt-6 lg:block">
          <div className="rotate-2"><EnvelopeArt /></div>
        </div>
      </section>

      <nav aria-label="More" className="mt-8 flex flex-wrap gap-3">
        <Link href="/inbox" className={pill}>Inbox</Link>
        <Link href="/birthdays" className={`${pill} lg:hidden`}>Birthdays</Link>
        <Link href="/guide" className={pill}>How Letters works</Link>
      </nav>
    </main>
  );
}
