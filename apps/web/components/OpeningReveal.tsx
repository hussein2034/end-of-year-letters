'use client';

import { useState } from 'react';
import { Lock } from 'lucide-react';
import type { OpeningStyle } from '@/lib/types';
import { Button } from './ui';

/**
 * Sealed-letter opening experience for the four styles. Renders the seal;
 * on open, animates per style and reveals children (the letter body).
 */
export default function OpeningReveal({
  style, recipientName, senderLabel, children, startOpen = false,
}: {
  style: OpeningStyle;
  recipientName: string;
  senderLabel?: string;
  children: React.ReactNode;
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);

  if (open) {
    return (
      <div className={`opening-open opening-${style}`}>
        {children}
      </div>
    );
  }

  const seal = (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={`Open your letter, ${recipientName}`}
      className="group relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-burgundy text-cream shadow-lg ring-4 ring-gold/50 transition hover:scale-105"
    >
      <span className="font-serif text-2xl font-bold">L</span>
      <Lock size={14} className="absolute -bottom-1 -right-1 rounded-full bg-gold p-0.5 text-burgundy-dark" />
    </button>
  );

  return (
    <div className="py-6 text-center">
      {style === 'wax' && (
        <div className="envelope mx-auto max-w-md rounded-2xl border border-burgundy/15 bg-[#fffdf5] px-6 py-12 shadow-xl">
          <p className="text-xs uppercase tracking-[0.25em] text-stone-500">A sealed letter for</p>
          <p className="mt-2 font-serif text-3xl font-bold text-burgundy-dark">{recipientName}</p>
          {senderLabel ? <p className="mt-1 text-sm text-stone-500">{senderLabel}</p> : null}
          <div className="mt-8">{seal}</div>
          <p className="mt-4 text-sm text-stone-500">Tap the wax seal to open</p>
        </div>
      )}
      {style === 'trifold' && (
        <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-burgundy/15 shadow-xl">
          <div className="bg-[#f7ead2] px-6 py-6">
            <p className="text-xs uppercase tracking-[0.25em] text-stone-500">Folded with care for</p>
            <p className="mt-2 font-serif text-3xl font-bold text-burgundy-dark">{recipientName}</p>
          </div>
          <div className="border-y border-dashed border-burgundy/25 bg-[#fff8e7] px-6 py-8">{seal}</div>
          <div className="bg-[#f7ead2] px-6 py-6 text-sm text-stone-500">
            {senderLabel || 'Tap to unfold your letter'}
          </div>
        </div>
      )}
      {style === 'scroll' && (
        <div className="mx-auto max-w-md">
          <div className="h-5 rounded-full bg-gradient-to-r from-[#8a6a35] via-gold to-[#8a6a35] shadow" />
          <div className="mx-3 border-x border-burgundy/15 bg-[#fdf3d8] px-6 py-12 shadow-xl">
            <p className="text-xs uppercase tracking-[0.25em] text-stone-500">A scroll for</p>
            <p className="mt-2 font-serif text-3xl font-bold text-burgundy-dark">{recipientName}</p>
            {senderLabel ? <p className="mt-1 text-sm text-stone-500">{senderLabel}</p> : null}
            <div className="mt-8">{seal}</div>
            <p className="mt-4 text-sm text-stone-500">Tap to unroll</p>
          </div>
          <div className="h-5 rounded-full bg-gradient-to-r from-[#8a6a35] via-gold to-[#8a6a35] shadow" />
        </div>
      )}
      {style === 'modern' && (
        <div className="mx-auto max-w-md rounded-[2rem] bg-burgundy px-6 py-12 text-cream shadow-xl">
          <p className="text-xs uppercase tracking-[0.25em] text-cream/70">You have a letter</p>
          <p className="mt-2 font-serif text-3xl font-bold">{recipientName}</p>
          {senderLabel ? <p className="mt-1 text-sm text-cream/70">{senderLabel}</p> : null}
          <Button variant="secondary" className="mt-8" onClick={() => setOpen(true)}>
            Open letter
          </Button>
        </div>
      )}
    </div>
  );
}
