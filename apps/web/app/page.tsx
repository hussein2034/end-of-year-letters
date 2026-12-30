'use client';

/**
 * Home — one-screen design-fidelity build (approved 2026-12-30).
 * Identity: live Dec-28. Outline/order: live Home (Figma structure):
 * eyebrow → headline → sub/actions → hero card | birthdays → continue →
 * prompt → business → contact. Desktop ≥900px two columns (1.15/.85,
 * gap 34, side padding-top 64) as live; mobile single column, same order.
 */
import Link from 'next/link';
import { Bell, Cake, Heart } from 'lucide-react';
import { Eyebrow, GlassCard, Seal, buttonClassName, pageHClass, subClass } from '@letters/ui';
import { useAuth } from '@/components/useAuth';

function dateEyebrow() {
  return new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

function Envelope() {
  return (
    <div aria-hidden className="relative w-[min(300px,86%)] aspect-[1.45] rounded-[10px] bg-[linear-gradient(160deg,#f2e2ba,#ecd9ae)] shadow-[0_24px_50px_rgba(90,60,20,.22)]">
      <div className="absolute inset-x-[5%] top-[8%] h-[84%] rounded-md bg-[#fffaf0] shadow" />
      <div className="absolute inset-0 bg-[linear-gradient(160deg,rgba(107,18,41,.08),rgba(198,156,74,.12))] [clip-path:polygon(0_0,100%_0,50%_100%)]" />
      <div className="absolute left-1/2 top-[52%] -translate-x-1/2 -translate-y-1/2"><Seal size={64} /></div>
    </div>
  );
}

function HeroCard({ href, cta }: { href: string; cta: string }) {
  return (
    <div className="my-4 overflow-hidden rounded-[30px] border border-white/80 bg-[rgba(255,252,246,.55)] shadow-[0_20px_44px_rgba(122,74,40,.16),inset_0_1px_0_#fff] backdrop-blur-[14px] backdrop-saturate-150">
      <div className="relative grid min-h-[196px] place-items-center bg-[radial-gradient(120%_130%_at_20%_0%,#7a1a2e,#4a0c1c_62%,#380816)] px-[18px] pb-5 pt-[26px]">
        <Envelope />
        <span aria-hidden className="absolute right-4 top-4 grid h-[42px] w-[34px] rotate-[4deg] place-items-center rounded-[3px] border-2 border-dashed border-[rgba(255,246,232,.85)] bg-[#5a0f1e] font-serif text-[#e8c678]">L</span>
      </div>
      <div className="p-[18px]">
        <p className="mb-1 font-serif text-2xl font-bold text-[#2a1210]">Something arrived in the post</p>
        <p className="mb-3.5 text-sm text-[#7c665e]">Sealed for you · break the seal when you&rsquo;re ready</p>
        <Link href={href} className={buttonClassName({ fullWidth: true, className: 'p-[17px] text-base' })}>{cta}</Link>
      </div>
    </div>
  );
}

function BirthdayCard() {
  return (
    <section aria-label="Birthdays coming soon" className="my-4 rounded-[28px] border border-white/80 bg-[rgba(255,252,246,.55)] p-[18px] shadow-[0_16px_38px_rgba(122,74,40,.12),inset_0_1px_0_rgba(255,255,255,.85)] backdrop-blur-[14px] backdrop-saturate-150">
      <div className="flex items-start gap-3">
        <span className="grid h-[46px] w-[46px] flex-none place-items-center rounded-2xl bg-[linear-gradient(155deg,#6d1626,#430a18)] text-[#e8c678]"><Cake size={24} /></span>
        <div className="min-w-0 flex-1">
          <strong className="font-serif text-xl">Never miss a birthday.</strong>
          <p className="mt-[3px] text-[13.5px] leading-[1.45] text-[#7c665e]">Birthday letters, countdowns and surprises are on the way.</p>
        </div>
        <span className="flex-none rounded-full border border-[#e8d29a] bg-[#f7e8c8] px-2.5 py-[5px] text-[11px] font-bold uppercase tracking-[.06em] text-[#7a5a16]">Coming soon</span>
      </div>
      <div aria-hidden className="my-3.5 flex gap-2.5">
        {[['--', 'days'], ['--', 'hrs'], ['--', 'min']].map(([n, u]) => (
          <span key={u} className="flex-1 rounded-2xl border border-white/90 bg-[rgba(255,253,248,.85)] px-1 py-2.5 text-center shadow-[0_6px_16px_rgba(122,74,40,.07)]">
            <b className="block font-serif text-2xl text-[#5a0f1e]">{n}</b><i className="text-[11px] not-italic text-[#7c665e]">{u}</i>
          </span>
        ))}
      </div>
      <button type="button" disabled aria-disabled="true" className={buttonClassName({ fullWidth: true, className: 'p-[17px] text-base' })}>
        Write birthday letter — coming soon
      </button>
    </section>
  );
}

export default function Home() {
  const { user, loading } = useAuth(false);
  const first = (user?.user_metadata?.name as string | undefined)?.split(' ')[0];

  return (
    <main id="main-content" className="mx-auto w-full max-w-[440px] px-5 pb-[122px] pt-[26px] min-[900px]:max-w-[1040px] min-[900px]:px-9 min-[900px]:pb-[130px] min-[900px]:pt-10">
      <div className="min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)] min-[900px]:items-start min-[900px]:gap-[34px]">
        <div>
          <Eyebrow>{dateEyebrow()}</Eyebrow>
          <h1 className={`${pageHClass} my-2.5 mb-3.5`}>Some words<br />deserve a letter.</h1>
          {user ? (
            <div className="flex items-center gap-3">
              <p className={`${subClass} flex-1`}>Welcome back{first ? `, ${first}` : ''} · your letters are in the post</p>
              <span className="flex flex-none gap-2">
                <Link href="/inbox" aria-label="Notifications" className="grid h-11 w-11 place-items-center rounded-full border border-white/80 bg-[rgba(255,252,246,.55)] text-[#5a0f1e] backdrop-blur-[10px]"><Bell size={20} /></Link>
                <Link href="/inbox" aria-label="Inbox" className="grid h-11 w-11 place-items-center rounded-full border border-white/80 bg-[rgba(255,252,246,.55)] text-[#5a0f1e] backdrop-blur-[10px]"><Heart size={20} /></Link>
              </span>
            </div>
          ) : (
            <p className={subClass}>Write it, add up to five photos with notes, send it to a username or share one private link. They enter their name — and break the seal.</p>
          )}
          <HeroCard href={user ? '/letters' : '/write'} cta={user ? 'Break the seal' : 'Write a letter'} />
          {!loading && !user ? (
            <>
              <p className="text-left text-[13px] leading-normal text-[#7c665e]">A letter, sealed with care. Start writing now — no account needed. Sign up only to save or publish.</p>
              <Link href="/login" className={buttonClassName({ variant: 'secondary', fullWidth: true, className: 'mt-4 p-[17px] text-base' })}>Log in</Link>
            </>
          ) : null}
        </div>

        <div className="min-[900px]:pt-16">
          <BirthdayCard />
          <Eyebrow className="mb-2.5 mt-[22px]">Continue writing</Eyebrow>
          <GlassCard className="p-[22px]">
            <p className={subClass}>{user ? 'Your drafts and sent letters live here.' : 'No letters yet.'}</p>
            <Link href={user ? '/letters' : '/write'} className="font-semibold text-[#5a0f1e]">{user ? 'Open my letters →' : 'Create your first →'}</Link>
          </GlassCard>
          <Link href="/write" className="mt-4 block rounded-[26px] bg-[linear-gradient(150deg,#6d1626,#430a18)] p-[22px] text-[#fdf3e3] shadow-[0_16px_38px_rgba(122,74,40,.16)]">
            <Eyebrow className="!text-[#e8c678]">✦ Today&rsquo;s prompt</Eyebrow>
            <p className="mt-2 font-serif text-[22px]">Who made your year softer?</p>
            <p className="mt-1 text-sm opacity-85">Write it in 2 minutes →</p>
          </Link>
          <GlassCard className="mt-4 p-[22px]">
            <strong>For business owners</strong>
            <p className={`${subClass} my-1`}>Appreciate customers with branded letters. 10 free sends a month.</p>
            <Link href="/business" className="font-semibold text-[#5a0f1e]">Business templates →</Link>
          </GlassCard>
          <p className="mt-6 text-left text-[13px] text-[#7c665e]">
            <Link href="/contact" className="underline">Contact the developer</Link>
            {' · '}<Link href="/guide" className="underline">Guide</Link>
          </p>
          <p className="mt-2 text-left text-xs text-[#7c665e]">Letters — created by Iconic Kreation.</p>
        </div>
      </div>
    </main>
  );
}
