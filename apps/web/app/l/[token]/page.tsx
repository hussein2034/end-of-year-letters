'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { Flag, MessageCircleReply, PenLine, Send } from 'lucide-react';
import {
  Button, Card, Field, LinkButton, Notice, PageShell, Spinner,
} from '@/components/ui';
import OpeningReveal from '@/components/OpeningReveal';
import { createClient } from '@/lib/supabase/client';
import { friendlyError, isSetupError } from '@/lib/helpers';
import { REPORT_REASONS } from '@/lib/constants';
import type { LetterPhoto, OpeningStyle } from '@/lib/types';

/* eslint-disable @typescript-eslint/no-explicit-any */

interface OpenedLetter {
  recipientName: string;
  message: string;
  openingStyle: OpeningStyle;
  senderLabel: string;
  photos: (LetterPhoto & { displayUrl: string | null })[];
  openedAt: string | null;
}

function normalizeOpened(data: any): OpenedLetter | { error: string } {
  const payload = Array.isArray(data) ? data[0] : data;
  if (!payload || typeof payload !== 'object') {
    return { error: 'We could not find this letter. The link may be wrong, expired, or revoked by the sender.' };
  }
  if (payload.ok === false || payload.error || payload.reason) {
    // open_letter deliberately returns one generic error so wrong name,
    // expired, revoked and unknown links are indistinguishable.
    return {
      error:
        'We could not unseal this letter. Either the name does not match the envelope ' +
        '(check the spelling — try the name the sender would use for you), or the link ' +
        'has expired or been revoked.',
    };
  }
  const letter = payload.letter && typeof payload.letter === 'object' ? payload.letter : payload;
  const message = letter.message ?? letter.body ?? payload.message;
  if (typeof message !== 'string') {
    return { error: 'We could not find this letter. The link may be wrong, expired, or revoked by the sender.' };
  }
  const photos: LetterPhoto[] = Array.isArray(payload.photos)
    ? payload.photos
    : Array.isArray(letter.photos)
      ? letter.photos
      : [];
  const senderObj = letter.sender && typeof letter.sender === 'object' ? letter.sender : null;
  const senderName =
    senderObj?.display_name ||
    (senderObj?.username ? `@${senderObj.username}` : null) ||
    letter.sender_name || payload.sender_name || null;
  return {
    recipientName: letter.recipient_name || payload.recipient_name || 'Friend',
    message,
    openingStyle: (['wax', 'trifold', 'scroll', 'modern'].includes(letter.opening_style)
      ? letter.opening_style
      : 'wax') as OpeningStyle,
    senderLabel: senderName ? `From ${senderName}` : 'From someone who cares',
    photos: photos.map((p: any, i: number) => ({
      id: p.id || `photo-${i}`,
      letter_id: p.letter_id || '',
      storage_path: p.storage_path || null,
      caption: p.caption || '',
      note: p.note || '',
      sort_order: p.sort_order ?? i,
      erased_at: p.erased_at || (p.erased ? new Date().toISOString() : null),
      url: p.url || null,
      signed_url: p.signed_url || null,
      displayUrl: p.url || p.signed_url || null,
    })),
    openedAt: letter.opened_at || payload.opened_at || null,
  };
}

export default function RecipientPage() {
  const params = useParams();
  const token = decodeURIComponent(String(params?.token && params.token !== '_' ? params.token : (typeof window !== 'undefined' ? window.location.pathname.split('/').filter(Boolean).pop() || '' : '')));

  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [opened, setOpened] = useState<OpenedLetter | null>(null);

  const [replyName, setReplyName] = useState('');
  const [replyMessage, setReplyMessage] = useState('');
  const [replySent, setReplySent] = useState(false);

  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportSent, setReportSent] = useState(false);

  async function openLetter(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setError('Type your name as the sender wrote it on the envelope.'); return; }
    setBusy('open'); setError(null); setSetup(false);
    try {
      const sb = createClient();
      const { data, error: err } = await sb.rpc('open_letter', {
        p_token: token, p_name: name.trim(),
      });
      if (err) {
        if (isSetupError(err)) {
          setSetup(true);
          setError(
            'This letter cannot be opened yet: the server function that checks your name ' +
            'and unseals letters (open_letter) has not been applied to the new database. ' +
            'Your link is preserved — try again once the migration lands, or ask the sender.',
          );
        } else if (/name/i.test(err.message || '')) {
          setError('That name does not match the name on the envelope. Check the spelling and try the name the sender would have used for you.');
        } else if (/expir/i.test(err.message || '')) {
          setError('This letter link has expired. Ask the sender for a fresh link.');
        } else if (/revok/i.test(err.message || '')) {
          setError('The sender has revoked this letter link.');
        } else {
          setError('We could not find this letter. The link may be wrong, expired, or revoked by the sender.');
        }
        return;
      }
      const normalized = normalizeOpened(data);
      if ('error' in normalized) { setError(normalized.error); return; }
      // Recipients have no storage access; the server signs photo URLs after
      // re-verifying token+name (needs SUPABASE_SECRET_KEY server-side).
      if (normalized.photos.some((p) => p.storage_path && !p.displayUrl)) {
        try {
          const res = await fetch('/api/letter-photos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, name: name.trim() }),
          });
          const json = await res.json().catch(() => ({}));
          const urls: Record<string, string> = json.urls || {};
          normalized.photos = normalized.photos.map((p) => ({
            ...p, displayUrl: p.displayUrl || urls[p.id] || null,
          }));
          if (json.notice && normalized.photos.some((p) => p.storage_path && !p.displayUrl)) {
            setNotice(String(json.notice));
          }
        } catch {
          /* photos degrade to placeholders; letter text still opens */
        }
      }
      setOpened(normalized);
      setReplyName(name.trim());
    } catch (e2) {
      setError(friendlyError(e2, 'Something went wrong opening this letter. Please try again.'));
    } finally {
      setBusy(null);
    }
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!replyMessage.trim()) { setError('Write your reply first.'); return; }
    setBusy('reply'); setError(null);
    try {
      const { data, error: err } = await createClient().rpc('reply_to_letter', {
        p_token: token,
        p_name: name.trim(), // recipient-name check, as typed to open
        p_message: replyMessage.trim(),
        p_sender_name: replyName.trim() || null,
      });
      if (err) throw err;
      if (data && data.ok === false) {
        throw new Error(
          data.error === 'invalid_message'
            ? 'Your reply is empty or too long (5,000 characters max).'
            : 'This letter link no longer accepts replies (expired or revoked).',
        );
      }
      setReplySent(true);
      setReplyMessage('');
    } catch (e2) {
      setError(isSetupError(e2)
        ? 'Replies are not wired up on the server yet (reply_to_letter RPC pending). Your words are safe here — copy them and try again later.'
        : friendlyError(e2, 'Your reply could not be sent. Please try again.'));
    } finally {
      setBusy(null);
    }
  }

  async function sendReport(e: React.FormEvent) {
    e.preventDefault();
    setBusy('report'); setError(null);
    try {
      const reason = reportDetails.trim()
        ? `${reportReason}: ${reportDetails.trim()}`
        : reportReason;
      const { data, error: err } = await createClient().rpc('report_letter', {
        p_token: token, p_reason: reason, p_name: name.trim() || null,
      });
      if (err) throw err;
      if (data && data.ok === false) {
        throw new Error('This letter could not be reported — the link may have expired or been revoked.');
      }
      setReportSent(true);
      setShowReport(false);
    } catch (e2) {
      setError(isSetupError(e2)
        ? 'Reporting is not wired up on the server yet (report_letter RPC pending). Please contact the developer from the Contact page instead.'
        : friendlyError(e2, 'Your report could not be sent. Please try again.'));
    } finally {
      setBusy(null);
    }
  }

  const reportBlock = (
    <div className="mt-6 text-center">
      {reportSent ? (
        <Notice kind="success">Thank you — this letter has been reported and will be reviewed.</Notice>
      ) : showReport ? (
        <Card className="text-left">
          <form onSubmit={sendReport} className="space-y-3">
            <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-[#2A0D12]">
              <Flag size={17} /> Report this letter
            </h2>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-[#2A0D12]">Reason</span>
              <select className="field" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                {REPORT_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-[#2A0D12]">Details (optional)</span>
              <textarea className="field min-h-20" value={reportDetails} maxLength={1000}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Anything the reviewer should know…" />
            </label>
            <div className="flex gap-2">
              <Button type="submit" variant="danger" disabled={busy === 'report'}>
                {busy === 'report' ? 'Sending…' : 'Send report'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setShowReport(false)}>Cancel</Button>
            </div>
          </form>
        </Card>
      ) : (
        <button type="button" onClick={() => setShowReport(true)}
          className="inline-flex items-center gap-1 text-xs text-ink-mute underline hover:text-burgundy">
          <Flag size={12} /> Report this letter
        </button>
      )}
    </div>
  );

  if (!opened) {
    return (
      <PageShell size="wide">
        <div className="rise mx-auto max-w-[880px] pt-2 lg:pt-6">
          <p className="eyebrow">A letter for you</p>
          <h1 className="mt-3 font-serif text-[36px] font-bold leading-[1.15] text-[#2A0D12]">
            Someone sealed this for you
          </h1>
          <p className="mt-2 text-[15px] text-ink-soft">Enter your name to open your letter.</p>
          <div aria-hidden className="figma-envelope mx-auto mt-10 aspect-[1.55] w-full max-w-[560px] rotate-1">
            <span className="absolute right-[7%] top-[16%] grid h-16 w-14 place-items-center rounded-md bg-[#5a0f1e] font-serif text-xl font-bold text-[#f3e3bd] shadow">L</span>
            <span className="absolute left-1/2 top-[52%] grid h-[76px] w-[76px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#5a0f1e] font-serif text-[28px] font-bold text-[#f3e3bd] shadow">L</span>
            <span className="absolute bottom-[8%] left-[8%] -rotate-2 [font-family:var(--font-caveat)] text-2xl font-semibold text-[#2a1210]">for you, sealed with love</span>
          </div>
          <div className="glass-card mx-auto -mt-6 w-full max-w-[640px] p-6 sm:p-7">
            <form onSubmit={openLetter} className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
              <Field label="Your name" value={name} autoComplete="name" maxLength={80}
                onChange={(e) => setName(e.target.value)} placeholder="Enter your name" />
              <Button type="submit" disabled={busy === 'open'} className="min-w-[170px]">
                {busy === 'open' ? 'Unsealing…' : 'Open letter'}
              </Button>
            </form>
            {busy === 'open' ? <Spinner label="Checking the seal…" /> : null}
          </div>
          {error ? <div className="mx-auto mt-4 max-w-[640px]"><Notice kind={setup ? 'warn' : 'error'}>{error}</Notice></div> : null}
          <div className="text-center">{reportBlock}</div>
          <p className="mt-8 text-center text-sm text-ink-mute">
            Want to write one back?{' '}
            <LinkButton href="/write" variant="ghost" className="px-1 py-0">
              <PenLine size={14} /> Create your own letter
            </LinkButton>
          </p>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div className="mx-auto max-w-2xl">
        {error ? <div className="mb-4"><Notice kind="error">{error}</Notice></div> : null}
        {notice ? <div className="mb-4"><Notice kind="warn">{notice}</Notice></div> : null}
        <OpeningReveal
          style={opened.openingStyle}
          recipientName={opened.recipientName}
          senderLabel={opened.senderLabel}
        >
          <article className="letter-paper mx-auto max-w-xl p-6 pt-9 sm:p-9 sm:pt-11">
            <p className="whitespace-pre-wrap font-serif text-lg leading-relaxed text-[#2A0D12]">
              {opened.message}
            </p>

            {opened.photos.length ? (
              <section className="mt-7 border-t border-burgundy/10 pt-5">
                <h2 className="text-center eyebrow">
                  Memory book
                </h2>
                <div className="memory-shelf mt-4 flex gap-4 overflow-x-auto pb-3">
                  {opened.photos.map((p, i) => (
                    <figure key={p.id} className="polaroid w-56 shrink-0">
                      {p.displayUrl && !p.erased_at ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.displayUrl} alt={p.caption || `Memory photo ${i + 1}`}
                          className="h-52 w-full object-cover" />
                      ) : (
                        <div className="flex h-52 w-full items-center justify-center bg-[#F3DFAE]/70 px-4 text-center text-xs text-ink-mute">
                          This photo has been erased — photos live for 24 hours after opening. The words stay.
                        </div>
                      )}
                      {p.caption ? (
                        <figcaption className="mt-2 text-2xl leading-tight">
                          {p.caption}
                        </figcaption>
                      ) : null}
                      {p.note ? <p className="hand mt-0.5 text-center text-lg leading-tight text-ink-soft">{p.note}</p> : null}
                    </figure>
                  ))}
                </div>
                <p className="text-center text-xs text-ink-mute">
                  Photos are erased 24 hours after the letter is first opened.
                </p>
              </section>
            ) : null}

            <p className="hand mt-6 text-center text-3xl">{opened.senderLabel}</p>
          </article>
        </OpeningReveal>

        <Card className="mt-6">
          <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-[#2A0D12]">
            <MessageCircleReply size={20} className="text-[#8A6A1F]" /> Reply on this link
          </h2>
          {replySent ? (
            <div className="mt-3">
              <Notice kind="success">
                Reply sent. It will appear in the sender&apos;s Letters inbox.
              </Notice>
            </div>
          ) : (
            <form onSubmit={sendReply} className="mt-4 space-y-3">
              <Field label="Your name" value={replyName} maxLength={80}
                onChange={(e) => setReplyName(e.target.value)} placeholder="So they know it is you" />
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-[#2A0D12]">Your reply</span>
                <textarea className="field min-h-28 font-serif leading-relaxed" value={replyMessage}
                  maxLength={5000} onChange={(e) => setReplyMessage(e.target.value)}
                  placeholder="Say it back…" />
              </label>
              <Button type="submit" disabled={busy === 'reply'} className="w-full py-3">
                <Send size={16} /> {busy === 'reply' ? 'Sending…' : 'Send reply'}
              </Button>
            </form>
          )}
        </Card>

        <div className="mt-6 text-center">
          <LinkButton href="/write" variant="secondary">
            <PenLine size={16} /> Write your own sealed letter — free
          </LinkButton>
        </div>
        {reportBlock}
      </div>
    </PageShell>
  );
}
