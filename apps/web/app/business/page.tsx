'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Briefcase, Copy, Eye, Search, Send } from 'lucide-react';
import {
  Button, Card, EmptyState, Notice, PageShell, SetupNotice, Spinner,
} from '@/components/ui';
import { useAuth } from '@/components/useAuth';
import { createClient } from '@/lib/supabase/client';
import {
  consumeBusinessSend, createLetterLink, getBusinessUsage, saveLetter,
  searchProfiles, sendDirect,
} from '@/lib/letters';
import { BUSINESS_FREE_SENDS, BUSINESS_TEMPLATES } from '@/lib/constants';
import { copyText, fmtDate, friendlyError, isSetupError, monthKey } from '@/lib/helpers';
import type { Letter, Profile } from '@/lib/types';

export default function BusinessPage() {
  const { loading, user, profile, setupPending } = useAuth(true);
  const [businessName, setBusinessName] = useState('');
  const [templateKey, setTemplateKey] = useState(BUSINESS_TEMPLATES[0].key);
  const [recipient, setRecipient] = useState('');
  const [message, setMessage] = useState('');
  const [usage, setUsage] = useState<number | null>(null);
  const [usageError, setUsageError] = useState(false);
  const [history, setHistory] = useState<{ month: string; sends: number }[]>([]);
  const [businessLetters, setBusinessLetters] = useState<Letter[]>([]);
  const [fetching, setFetching] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  const [usernameQuery, setUsernameQuery] = useState('');
  const [results, setResults] = useState<Profile[]>([]);
  const [selected, setSelected] = useState<Profile | null>(null);

  const template = useMemo(
    () => BUSINESS_TEMPLATES.find((t) => t.key === templateKey) || BUSINESS_TEMPLATES[0],
    [templateKey],
  );
  const remaining = usage === null ? null : Math.max(0, BUSINESS_FREE_SENDS - usage);
  const quotaKnownExhausted = usage !== null && usage >= BUSINESS_FREE_SENDS;

  function applyTemplate(key: string, biz = businessName, name = recipient) {
    const t = BUSINESS_TEMPLATES.find((x) => x.key === key) || BUSINESS_TEMPLATES[0];
    setTemplateKey(key);
    setMessage(
      t.body
        .replaceAll('{{name}}', name.trim() || 'there')
        .replaceAll('{{business}}', biz.trim() || profile?.display_name || 'our team'),
    );
  }

  const load = useCallback(async () => {
    if (!user) return;
    setFetching(true);
    const sb = createClient();
    const [usageRes, lettersRes, historyRes] = await Promise.all([
      getBusinessUsage(sb, user.id),
      sb.from('letters').select('*').eq('owner_id', user.id).eq('is_business', true)
        .order('created_at', { ascending: false }).limit(20),
      sb.from('business_usage').select('*').eq('user_id', user.id)
        .order('month', { ascending: false }).limit(6),
    ]);
    if (usageRes.error) {
      // business_usage has no RLS policy in migration 1.
      setUsage(null);
      setUsageError(true);
    } else {
      setUsage(usageRes.sends);
      setUsageError(false);
    }
    setBusinessLetters((lettersRes.data || []) as Letter[]);
    setHistory((historyRes.data || []) as { month: string; sends: number }[]);
    setFetching(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (profile?.display_name && !businessName) {
      setBusinessName(profile.display_name);
      if (!message) applyTemplate(templateKey, profile.display_name, recipient);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  function validate(): string | null {
    if (!recipient.trim()) return 'Add the customer name — they type it to open the letter.';
    if (!message.trim()) return 'The letter message is empty.';
    if (quotaKnownExhausted) {
      return `You have used all ${BUSINESS_FREE_SENDS} free business sends for ${monthKey()}. Your quota resets next month.`;
    }
    return null;
  }

  /**
   * Save as draft, atomically consume one monthly send, then publish.
   * If the quota RPC is not applied yet, proceed with an honest warning
   * rather than blocking the send.
   */
  async function persistBusinessLetter() {
    const sb = createClient();
    const letter = await saveLetter(sb, {
      ownerId: user.id, recipientName: recipient, message,
      openingStyle: 'modern', status: 'draft',
      isBusiness: true, templateKey,
    });
    const consumed = await consumeBusinessSend(sb);
    if (consumed.quotaExceeded) {
      throw new Error(
        `You have used all ${BUSINESS_FREE_SENDS} free business sends this month. ` +
        'The letter was saved as a draft; your quota resets next month.',
      );
    }
    if (!consumed.ok && consumed.setupPending) {
      setNotice(
        'Letter sent, but the quota service is not applied yet, so this send was not ' +
        'counted against your monthly limit.',
      );
    } else if (!consumed.ok) {
      throw new Error('The business quota check failed. The letter was saved as a draft — please try again.');
    }
    const { error: pubErr } = await sb.from('letters')
      .update({ status: 'published' }).eq('id', letter.id).eq('owner_id', user.id);
    if (pubErr) throw pubErr;
    return { ...letter, status: 'published' as const };
  }

  async function sendByLink() {
    const v = validate();
    if (v) { setError(v); return; }
    setBusy('link'); setError(null); setShareUrl(null);
    try {
      const letter = await persistBusinessLetter();
      const { url } = await createLetterLink(createClient(), letter.id, null);
      setShareUrl(url);
      if (!usageError) setNotice('Business letter published. Share the link with your customer.');
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusy(null); }
  }

  async function onSearch() {
    setError(null);
    try {
      const found = await searchProfiles(createClient(), usernameQuery);
      setResults(found.filter((p) => p.id !== user.id));
      if (!found.length) setNotice('No public profile matched that username.');
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  async function sendDirectToCustomer() {
    const v = validate();
    if (v) { setError(v); return; }
    if (!selected) { setError('Search for and select the customer username first.'); return; }
    if (selected.allow_direct_letters === false) {
      setError(`@${selected.username || 'this user'} is not accepting direct letters.`); return;
    }
    setBusy('direct'); setError(null);
    try {
      const letter = await persistBusinessLetter();
      await sendDirect(createClient(), letter.id, selected.id, false);
      setNotice(`Business letter sent direct to @${selected.username || 'them'}.`);
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusy(null); }
  }

  if (loading) return <Spinner label="Loading Business…" />;

  const openedCount = businessLetters.filter((l) => l.opened_at).length;

  return (
    <PageShell
      title="Letters for business"
      subtitle={`Customer letters that feel personal, not like bulk mail. ${BUSINESS_FREE_SENDS} free sends every month.`}
      wide
    >
      <div className="space-y-5">
        {setupPending ? <SetupNotice /> : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
        {notice ? <Notice kind="success">{notice}</Notice> : null}

        <div className="grid gap-4 sm:grid-cols-3 lg:gap-6">
          <Card className="py-4 text-center">
            <p className="font-serif text-3xl font-bold text-burgundy">
              {usage === null ? '—' : `${usage}/${BUSINESS_FREE_SENDS}`}
            </p>
            <p className="text-xs uppercase tracking-wide text-stone-500">Sends used · {monthKey()}</p>
            {usage !== null ? (
              <div className="mx-auto mt-3 h-2 max-w-40 overflow-hidden rounded-full bg-stone-200">
                <div
                  className="h-full rounded-full bg-burgundy transition-all"
                  style={{ width: `${Math.min(100, (usage / BUSINESS_FREE_SENDS) * 100)}%` }}
                />
              </div>
            ) : null}
            <p className="mt-2 text-xs text-stone-500">
              {usageError
                ? 'Usage cannot be read yet (quota service pending) — it will show here once that lands.'
                : remaining === 0
                  ? 'Quota reached. It resets on the 1st of next month.'
                  : `${remaining} free send${remaining === 1 ? '' : 's'} left this month.`}
            </p>
          </Card>
          <Card className="py-4 text-center">
            <p className="font-serif text-3xl font-bold text-burgundy">{businessLetters.length}</p>
            <p className="text-xs uppercase tracking-wide text-stone-500">Business letters</p>
          </Card>
          <Card className="py-4 text-center">
            <p className="font-serif text-3xl font-bold text-burgundy">{openedCount}</p>
            <p className="text-xs uppercase tracking-wide text-stone-500">Opened by customers</p>
          </Card>
        </div>

        {history.length > 1 ? (
          <Card>
            <h2 className="font-serif text-lg font-semibold text-burgundy-dark">Usage history</h2>
            <ul className="mt-2 divide-y divide-burgundy/10 text-sm">
              {history.map((h) => (
                <li key={h.month} className="flex justify-between py-2">
                  <span>{h.month}</span>
                  <span className="font-medium">{h.sends} / {BUSINESS_FREE_SENDS} sends</span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        <Card>
          <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-burgundy-dark">
            <Briefcase size={20} className="text-gold" /> Send a customer letter
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:gap-6">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-burgundy-dark">Business name</span>
              <input className="field" value={businessName} maxLength={80}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Iconic Kreation" />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-burgundy-dark">Customer name</span>
              <input className="field" value={recipient} maxLength={80}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="They type this to open it" />
            </label>
          </div>

          <p className="mb-2 mt-5 text-sm font-medium text-burgundy-dark">Template</p>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
            {BUSINESS_TEMPLATES.map((t) => (
              <button
                key={t.key} type="button" aria-pressed={templateKey === t.key}
                onClick={() => applyTemplate(t.key)}
                className={`rounded-2xl border px-3 py-3 text-left transition ${
                  templateKey === t.key
                    ? 'border-burgundy bg-burgundy text-white shadow'
                    : 'border-burgundy/20 bg-white/80 hover:border-burgundy/50'
                }`}
              >
                <span className="block text-sm font-semibold">{t.label}</span>
                <span className={`mt-0.5 block text-xs ${templateKey === t.key ? 'text-cream/80' : 'text-stone-500'}`}>
                  {t.blurb}
                </span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-stone-500">
            Switching template rewrites the message below with your business and customer names filled in.
          </p>

          <label className="mt-4 block">
            <span className="mb-1 block text-sm font-medium text-burgundy-dark">
              Message ({template.label})
            </span>
            <textarea className="field min-h-52 font-serif leading-relaxed" value={message}
              maxLength={20000} onChange={(e) => setMessage(e.target.value)} />
          </label>

          <div className="mt-5 grid gap-5 md:grid-cols-2 lg:gap-8">
            <div className="rounded-2xl border border-burgundy/10 bg-white/60 p-4">
              <h3 className="font-semibold text-burgundy-dark">Send by link</h3>
              <p className="mt-1 text-sm text-stone-600">
                Publish and share the link by WhatsApp, email or DM. Counts as one monthly send.
              </p>
              <Button type="button" disabled={busy !== null || quotaKnownExhausted}
                onClick={sendByLink} className="mt-3 w-full py-3">
                <Send size={16} /> {busy === 'link' ? 'Publishing…' : 'Publish & get link'}
              </Button>
              {shareUrl ? (
                <div className="mt-3 space-y-2">
                  <div className="break-all rounded-xl bg-burgundy/5 px-3 py-2 text-sm font-medium text-burgundy">
                    {shareUrl}
                  </div>
                  <Button type="button" variant="secondary" className="w-full"
                    onClick={async () => setNotice(await copyText(shareUrl) ? 'Link copied.' : 'Copy failed — long-press the link.')}>
                    <Copy size={15} /> Copy link
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="rounded-2xl border border-burgundy/10 bg-white/60 p-4">
              <h3 className="font-semibold text-burgundy-dark">Send direct to username</h3>
              <p className="mt-1 text-sm text-stone-600">
                If your customer is on Letters, send it straight to their inbox.
              </p>
              <div className="mt-3 flex gap-2">
                <input className="field" placeholder="@username" value={usernameQuery}
                  onChange={(e) => { setUsernameQuery(e.target.value); setSelected(null); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void onSearch(); } }} />
                <Button type="button" variant="secondary" onClick={onSearch}>
                  <Search size={16} /> Find
                </Button>
              </div>
              {results.length ? (
                <ul className="mt-2 space-y-1">
                  {results.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => setSelected(p)}
                        className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${
                          selected?.id === p.id ? 'border-burgundy bg-burgundy/5' : 'border-stone-200 bg-white'
                        }`}>
                        <span className="font-semibold text-burgundy-dark">{p.display_name || 'Letters user'}</span>{' '}
                        <span className="text-stone-500">@{p.username || '—'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Button type="button" disabled={busy !== null || !selected || quotaKnownExhausted}
                onClick={sendDirectToCustomer} className="mt-3 w-full py-3">
                <Send size={16} />
                {busy === 'direct' ? 'Sending…' : selected ? `Send to @${selected.username || 'them'}` : 'Select a customer'}
              </Button>
            </div>
          </div>
          <p className="mt-3 text-xs text-stone-500">
            Want photos or a different opening style?{' '}
            <Link href={`/write?template=${templateKey}`} className="underline">
              Open this template in the full editor
            </Link>.
          </p>
        </Card>

        <Card>
          <h2 className="font-serif text-xl font-semibold text-burgundy-dark">Recent business letters</h2>
          {fetching ? (
            <Spinner label="Loading…" />
          ) : businessLetters.length === 0 ? (
            <EmptyState
              title="No business letters yet"
              body="Your sent customer letters and whether they were opened will appear here."
            />
          ) : (
            <ul className="mt-3 divide-y divide-burgundy/10">
              {businessLetters.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-medium text-burgundy-dark">
                      For {l.recipient_name}
                      <span className="ml-2 text-xs font-normal capitalize text-stone-500">
                        {(l.template_key || 'business').replaceAll('-', ' ')} · {l.status}
                      </span>
                    </p>
                    <p className="text-xs text-stone-500">{fmtDate(l.created_at)}</p>
                  </div>
                  <span className={`inline-flex items-center gap-1 text-xs font-medium ${l.opened_at ? 'text-emerald-700' : 'text-stone-500'}`}>
                    <Eye size={14} /> {l.opened_at ? `Opened ${fmtDate(l.opened_at)}` : 'Not opened yet'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
