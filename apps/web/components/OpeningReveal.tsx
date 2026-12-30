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
      className="seal pressable group relative z-10 mx-auto flex h-20 w-20 items-center justify-center rounded-full transition hover:scale-105 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#C69C4A]/80 focus-visible:ring-offset-2"
    >
      <span className="font-serif text-2xl font-bold">L</span>
      <Lock size={14} className="absolute -bottom-1 -right-1 rounded-full bg-[#C69C4A] p-0.5 text-[#2A0D12]" />
    </button>
  );

  return (
    <div className="py-6 text-center">
      {style === 'wax' && (
        <div className="envelope mx-auto max-w-md rounded-[26px] px-6 py-12 sm:px-10">
          <p className="eyebrow relative z-10">A sealed letter for</p>
          <p className="relative z-10 mt-2 font-serif text-3xl font-bold text-[#2A0D12] sm:text-4xl">{recipientName}</p>
          {senderLabel ? <p className="hand relative z-10 mt-1 text-2xl leading-tight">{senderLabel}</p> : null}
          <div className="mt-8">{seal}</div>
          <p className="hand relative z-10 mt-4 text-xl text-ink-soft">Tap the wax seal to open</p>
        </div>
      )}
      {style === 'trifold' && (
        <div className="mx-auto max-w-md overflow-hidden rounded-[26px] border border-white/90 shadow-[0_22px_48px_rgba(122,74,40,0.24)]">
          <div aria-hidden className="airmail" />
          <div className="bg-[#F3DFAE] px-6 py-6">
            <p className="eyebrow relative z-10">Folded with care for</p>
            <p className="relative z-10 mt-2 font-serif text-3xl font-bold text-[#2A0D12] sm:text-4xl">{recipientName}</p>
          </div>
          <div className="border-y border-dashed border-burgundy/30 bg-[#FFF8E7] px-6 py-8">{seal}</div>
          <div className="hand bg-[#F3DFAE] px-6 py-6 text-2xl leading-tight text-ink-soft">
            {senderLabel || 'Tap to unfold your letter'}
          </div>
        </div>
      )}
      {style === 'scroll' && (
        <div className="mx-auto max-w-md">
          <div className="h-5 rounded-full bg-gradient-to-r from-[#8A6A1F] via-[#C69C4A] to-[#8A6A1F] shadow-[0_8px_20px_rgba(122,74,40,0.3)]" />
          <div className="letter-paper mx-3 rounded-none px-6 py-12">
            <p className="eyebrow relative z-10">A scroll for</p>
            <p className="relative z-10 mt-2 font-serif text-3xl font-bold text-[#2A0D12] sm:text-4xl">{recipientName}</p>
            {senderLabel ? <p className="hand relative z-10 mt-1 text-2xl leading-tight">{senderLabel}</p> : null}
            <div className="mt-8">{seal}</div>
            <p className="hand mt-4 text-xl text-ink-soft">Tap to unroll</p>
          </div>
          <div className="h-5 rounded-full bg-gradient-to-r from-[#8A6A1F] via-[#C69C4A] to-[#8A6A1F] shadow-[0_8px_20px_rgba(122,74,40,0.3)]" />
        </div>
      )}
      {style === 'modern' && (
        <div className="relative mx-auto max-w-md overflow-hidden rounded-[26px] bg-[#5A0F1E] px-6 py-12 text-cream shadow-[0_24px_52px_rgba(90,15,30,0.38)] sm:px-10">
          <div aria-hidden className="airmail absolute inset-x-0 top-0" />
          <p className="eyebrow !text-[#E3C98C]">You have a letter</p>
          <p className="mt-2 font-serif text-3xl font-bold">{recipientName}</p>
          {senderLabel ? <p className="hand mt-1 text-2xl leading-tight !text-[#F3DFAE]">{senderLabel}</p> : null}
          <Button variant="secondary" className="mt-8" onClick={() => setOpen(true)}>
            Open letter
          </Button>
        </div>
      )}
    </div>
  );
}
