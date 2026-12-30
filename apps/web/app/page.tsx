'use client';

import Link from 'next/link';
import {
  PenLine, Link2, MessageCircleReply, Images, Sparkles, Briefcase, Cake, BookOpen, Lock,
} from 'lucide-react';
import { Card, LinkButton } from '@/components/ui';
import { useAuth } from '@/components/useAuth';
import { OPENING_STYLES } from '@/lib/constants';

export default function Home() {
  const { user, loading } = useAuth(false);

  return (
    <main id="main-content" className="mx-auto w-full max-w-6xl px-4 pb-32 pt-10 sm:px-6 lg:px-8 lg:pb-20 lg:pt-16 xl:max-w-7xl">
      <section className="text-center">
        <div className="rise mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-burgundy shadow-xl ring-4 ring-gold/50 float-seal">
          <span className="font-serif text-4xl font-bold text-cream">L</span>
        </div>
        <p className="rise rise-1 text-sm font-semibold uppercase tracking-[0.3em] text-gold">
          End-of-Year Letters
        </p>
        <h1 className="rise rise-2 mx-auto mt-3 max-w-3xl font-serif text-4xl font-bold leading-tight text-burgundy-dark sm:text-6xl lg:text-7xl">
          Say it before the year ends.
        </h1>
        <p className="rise rise-3 mx-auto mt-4 max-w-xl text-lg text-stone-600">
          Write a sealed digital letter, add up to five photos in a memory book, and send it
          by link or straight to their username. They open it with just their name — and can
          reply on the same link.
        </p>
        <div className="rise rise-4 mt-8 flex flex-wrap items-center justify-center gap-3">
          <LinkButton href="/write" className="px-7 py-3 text-base">
            <PenLine size={18} /> Create your letter
          </LinkButton>
          {!loading && !user ? (
            <LinkButton href="/login" variant="secondary" className="px-7 py-3 text-base">
              Log in
            </LinkButton>
          ) : null}
          {!loading && user ? (
            <LinkButton href="/letters" variant="secondary" className="px-7 py-3 text-base">
              My letters
            </LinkButton>
          ) : null}
        </div>
        <p className="mt-3 text-xs text-stone-500">Free to send. No app needed for the person receiving it.</p>
      </section>

      <section className="mt-14 grid gap-4 sm:grid-cols-3 lg:mt-20 lg:gap-6">
        {[
          {
            icon: PenLine, title: '1. Write & seal',
            body: 'Pick an opening style — wax seal, trifold, scroll or modern — and add photos with captions and notes.',
          },
          {
            icon: Link2, title: '2. Send your way',
            body: 'Share a private link anywhere, or send direct to a username, named or anonymous.',
          },
          {
            icon: MessageCircleReply, title: '3. Get a reply',
            body: 'They open it by name only (no PIN, no account) and can reply right on the same link.',
          },
        ].map(({ icon: Icon, title, body }) => (
          <Card key={title}>
            <Icon className="text-burgundy" size={26} />
            <h2 className="mt-3 font-serif text-xl font-semibold text-burgundy-dark">{title}</h2>
            <p className="mt-1 text-sm text-stone-600">{body}</p>
          </Card>
        ))}
      </section>

      <section className="mt-10 lg:mt-16">
        <h2 className="text-center font-serif text-2xl font-bold text-burgundy-dark lg:text-3xl">Four ways to open</h2>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:gap-5 lg:grid-cols-4">
          {OPENING_STYLES.map((s) => (
            <Link key={s.key} href={`/write?style=${s.key}`} className="group">
              <Card className="h-full text-center transition group-hover:-translate-y-0.5">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-burgundy/10 font-serif text-xl font-bold text-burgundy">
                  {s.label.charAt(0)}
                </div>
                <p className="mt-3 font-semibold text-burgundy-dark">{s.label}</p>
                <p className="mt-1 text-xs text-stone-500">{s.blurb}</p>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:mt-16 lg:grid-cols-4 lg:gap-6">
        <Card>
          <Sparkles className="text-gold" size={24} />
          <h2 className="mt-2 font-serif text-xl font-semibold text-burgundy-dark">Stuck for words?</h2>
          <p className="mt-1 text-sm text-stone-600">
            Blend up to four of thirty tones — warm, playful, apologetic, poetic… — and let AI
            draft it. You edit every word before it is sealed.
          </p>
          <LinkButton href="/write" variant="ghost" className="mt-3 px-0">Try the AI draft →</LinkButton>
        </Card>
        <Card>
          <Images className="text-gold" size={24} />
          <h2 className="mt-2 font-serif text-xl font-semibold text-burgundy-dark">A memory book inside</h2>
          <p className="mt-1 text-sm text-stone-600">
            Up to five photos, each with a caption and a note. Photos are erased 24 hours after
            the letter is opened — the words stay.
          </p>
          <LinkButton href="/guide" variant="ghost" className="mt-3 px-0">
            <BookOpen size={16} /> Read the guide
          </LinkButton>
        </Card>
        <Card>
          <Briefcase className="text-gold" size={24} />
          <h2 className="mt-2 font-serif text-xl font-semibold text-burgundy-dark">Letters for business</h2>
          <p className="mt-1 text-sm text-stone-600">
            Thank-you, welcome, apology and offer templates for your customers — 10 free sends
            every month.
          </p>
          <LinkButton href="/business" variant="ghost" className="mt-3 px-0">Open Business →</LinkButton>
        </Card>
        <Card className="relative overflow-hidden">
          <Cake className="text-stone-400" size={24} />
          <h2 className="mt-2 flex items-center gap-2 font-serif text-xl font-semibold text-stone-500">
            Birthdays <Lock size={16} />
          </h2>
          <p className="mt-1 text-sm text-stone-500">
            Birthday letters are coming soon. This section is locked while we finish it.
          </p>
          <LinkButton href="/birthdays" variant="ghost" className="mt-3 px-0 text-stone-500">
            See what is coming →
          </LinkButton>
        </Card>
      </section>

      <footer className="mt-14 text-center text-sm text-stone-500">
        <p>
          <Link href="/guide" className="underline">Guide</Link>
          {' · '}
          <Link href="/contact" className="underline">Contact the developer</Link>
          {' · '}
          <Link href="/business" className="underline">Business</Link>
        </p>
        <p className="mt-2 text-xs">Letters — created by Iconic Kreation. Add to your home screen for the full app feel.</p>
      </footer>
    </main>
  );
}
