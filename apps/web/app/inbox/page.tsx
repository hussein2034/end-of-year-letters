'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Ban, MailOpen, MessageCircleReply, PenLine } from 'lucide-react';
import {
  Button, Card, EmptyState, LinkButton, Notice, PageShell, SetupNotice, Spinner,
} from '@/components/ui';
import OpeningReveal from '@/components/OpeningReveal';
import { useAuth } from '@/components/useAuth';
import { createClient } from '@/lib/supabase/client';
import { signedPhotoUrl } from '@/lib/letters';
import { fmtDateTime, friendlyError, isSetupError } from '@/lib/helpers';
import type { DirectDelivery, Letter, LetterPhoto, Reply } from '@/lib/types';

/* eslint-disable @typescript-eslint/no-explicit-any */

interface ReplyWithLetter extends Reply {
  recipient_name?: string;
}

interface OpenedDirect {
  deliveryId: string;
  letter: Letter;
  photos: (LetterPhoto & { displayUrl: string | null })[];
  senderLabel: string;
}

export default function InboxPage() {
  const { loading, user, setupPending } = useAuth(true);
  const [tab, setTab] = useState<'direct' | 'replies'>('direct');
  const [deliveries, setDeliveries] = useState<DirectDelivery[]>([]);
  const [senderNames, setSenderNames] = useState<Record<string, string>>({});
  const [replies, setReplies] = useState<ReplyWithLetter[]>([]);
  const [fetching, setFetching] = useState(true);
  const [setup, setSetup] = useState(false);
  const [repliesSetup, setRepliesSetup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [opened, setOpened] = useState<OpenedDirect | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setFetching(true);
    const sb = createClient();

    // Direct deliveries addressed to me, with the letter joined when RLS allows.
    const { data: deliveryRows, error: dErr } = await sb
      .from('direct_deliveries')
      .select('*, letters(*)')
      .eq('recipient_id', user.id)
      .order('sent_at', { ascending: false });
    if (dErr) {
      // Join may be blocked by letters RLS; retry without it.
      const retry = await sb
        .from('direct_deliveries').select('*')
        .eq('recipient_id', user.id).order('sent_at', { ascending: false });
      if (retry.error) {
        setSetup(isSetupError(retry.error));
        if (!isSetupError(retry.error)) setError(friendlyError(retry.error));
      } else {
        setDeliveries((retry.data || []) as DirectDelivery[]);
      }
    } else {
      const rows = (deliveryRows || []) as DirectDelivery[];
      setDeliveries(rows);
      const ownerIds = Array.from(new Set(
        rows.filter((d) => !d.anonymous && d.letters?.owner_id).map((d) => d.letters!.owner_id),
      ));
      if (ownerIds.length) {
        const { data: profiles } = await sb
          .from('profiles').select('id,display_name,username').in('id', ownerIds);
        const names: Record<string, string> = {};
        (profiles || []).forEach((p: any) => {
          names[p.id] = p.username ? `@${p.username}` : p.display_name || 'A Letters user';
        });
        setSenderNames(names);
      }
    }

    // Replies to letters I sent.
    const { data: myLetters } = await sb
      .from('letters').select('id,recipient_name').eq('owner_id', user.id);
    const letterMap = new Map<string, string>(
      (myLetters || []).map((l: any) => [l.id, l.recipient_name]),
    );
    if (letterMap.size) {
      const { data: replyRows, error: rErr } = await sb
        .from('replies').select('*')
        .in('letter_id', Array.from(letterMap.keys()))
        .order('created_at', { ascending: false });
      if (rErr) {
        // replies has no owner-read RLS policy in migration 1 — expected
        // until the RPC/policy migration lands.
        setRepliesSetup(true);
      } else {
        setReplies(((replyRows || []) as Reply[]).map((r) => ({
          ...r, recipient_name: letterMap.get(r.letter_id),
        })));
      }
    }
    setFetching(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  async function setState(delivery: DirectDelivery, state: DirectDelivery['state']) {
    setBusyId(delivery.id); setError(null);
    try {
      const patch: Record<string, unknown> = { state };
      if (state === 'opened') patch.opened_at = new Date().toISOString();
      const { error: err } = await createClient()
        .from('direct_deliveries').update(patch).eq('id', delivery.id).eq('recipient_id', user.id);
      if (err) throw err;
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusyId(null); }
  }

  async function block(delivery: DirectDelivery) {
    if (!window.confirm('Block this sender? This letter will be hidden and they will be added to your block list (when their identity is known).')) return;
    setBusyId(delivery.id); setError(null);
    try {
      const sb = createClient();
      const { error: err } = await sb.from('direct_deliveries')
        .update({ state: 'blocked' }).eq('id', delivery.id).eq('recipient_id', user.id);
      if (err) throw err;
      const ownerId = delivery.letters?.owner_id;
      if (ownerId) {
        const { error: bErr } = await sb.from('blocks')
          .insert({ blocker_id: user.id, blocked_id: ownerId });
        if (bErr && !/duplicate|unique/i.test(bErr.message || '')) {
          setNotice('Letter blocked, but adding the sender to your block list failed: ' + friendlyError(bErr));
        } else {
          setNotice('Sender blocked. Manage blocks in Profile.');
        }
      } else {
        setNotice('Letter blocked. The sender identity was not available to add to your block list (anonymous or server-side opening pending).');
      }
      if (opened?.deliveryId === delivery.id) setOpened(null);
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusyId(null); }
  }

  async function openDelivery(delivery: DirectDelivery) {
    setBusyId(delivery.id); setError(null); setNotice(null);
    try {
      const sb = createClient();
      let letter: Letter | null = delivery.letters || null;
      let photos: LetterPhoto[] = [];

      if (!letter) {
        // Letter row is not readable under current RLS. Try a server RPC if
        // the pending migration provides one; otherwise say so honestly.
        const { data, error: rpcErr } = await sb.rpc('open_direct_delivery', {
          p_delivery_id: delivery.id,
        });
        if (!rpcErr && data) {
          const payload = Array.isArray(data) ? data[0] : data;
          letter = (payload?.letter || payload) as Letter;
          photos = (payload?.photos || []) as LetterPhoto[];
        }
      }
      if (!letter || !letter.message) {
        setError(
          'This letter is sealed server-side: recipients deliberately cannot read the ' +
          'letters table, and an open-direct-delivery RPC is still pending. ' +
          'You can still accept or block it, and it will open here once that lands.',
        );
        return;
      }
      if (!photos.length) {
        const { data: photoRows } = await sb.from('letter_photos')
          .select('*').eq('letter_id', letter.id).order('sort_order');
        photos = (photoRows || []) as LetterPhoto[];
      }
      const withUrls = await Promise.all(photos.map(async (p) => ({
        ...p,
        displayUrl: p.url || p.signed_url || (await signedPhotoUrl(sb, p.storage_path)),
      })));
      const senderLabel = delivery.anonymous
        ? 'From someone who cares (anonymous)'
        : `From ${senderNames[letter.owner_id] || 'a Letters user'}`;
      setOpened({ deliveryId: delivery.id, letter, photos: withUrls, senderLabel });
      await setState(delivery, 'opened');
      // Opening may have created a letter_opened notification for the sender.
      fetch('/api/push/dispatch', { method: 'POST' }).catch(() => undefined);
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusyId(null); }
  }

  if (loading) return <Spinner label="Loading your inbox…" />;

  const pendingCount = deliveries.filter((d) => d.state === 'pending').length;

  return (
    <PageShell title="Inbox" subtitle="Letters sent direct to you, and replies to letters you sent.">
      <div className="space-y-4">
        {setupPending || setup ? <SetupNotice /> : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
        {notice ? <Notice kind="success">{notice}</Notice> : null}

        <div className="flex gap-2" role="tablist" aria-label="Inbox sections">
          <button
            type="button" role="tab" aria-selected={tab === 'direct'}
            onClick={() => setTab('direct')}
            className={`rounded-full border px-4 py-2 text-sm font-semibold ${
              tab === 'direct' ? 'border-burgundy bg-burgundy text-white' : 'border-burgundy/25 bg-white/80 text-burgundy'
            }`}
          >
            Direct letters{pendingCount ? ` (${pendingCount} new)` : ''}
          </button>
          <button
            type="button" role="tab" aria-selected={tab === 'replies'}
            onClick={() => setTab('replies')}
            className={`rounded-full border px-4 py-2 text-sm font-semibold ${
              tab === 'replies' ? 'border-burgundy bg-burgundy text-white' : 'border-burgundy/25 bg-white/80 text-burgundy'
            }`}
          >
            Replies{replies.length ? ` (${replies.length})` : ''}
          </button>
        </div>

        {opened ? (
          <Card>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold text-burgundy-dark">Your letter</h2>
              <Button type="button" variant="ghost" onClick={() => setOpened(null)}>Close</Button>
            </div>
            <OpeningReveal
              style={opened.letter.opening_style || 'wax'}
              recipientName={opened.letter.recipient_name}
              senderLabel={opened.senderLabel}
            >
              <div className="mx-auto max-w-md rounded-2xl bg-[#fffdf5] p-6 shadow">
                <p className="whitespace-pre-wrap font-serif leading-relaxed">{opened.letter.message}</p>
                {opened.photos.length ? (
                  <div className="memory-shelf mt-5 flex gap-3 overflow-x-auto pb-2">
                    {opened.photos.map((p) => (
                      <figure key={p.id} className="w-44 shrink-0">
                        {p.displayUrl && !p.erased_at ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.displayUrl} alt={p.caption || 'Memory photo'} className="h-44 w-44 rounded-xl object-cover" />
                        ) : (
                          <div className="flex h-44 w-44 items-center justify-center rounded-xl bg-stone-200 px-3 text-center text-xs text-stone-500">
                            Photo erased (24 hours after opening)
                          </div>
                        )}
                        {p.caption ? <figcaption className="mt-1 text-center text-xs font-medium">{p.caption}</figcaption> : null}
                        {p.note ? <p className="text-center text-xs text-stone-500">{p.note}</p> : null}
                      </figure>
                    ))}
                  </div>
                ) : null}
                <p className="mt-4 text-center text-xs text-stone-500">{opened.senderLabel}</p>
              </div>
            </OpeningReveal>
          </Card>
        ) : null}

        {fetching ? (
          <Spinner label="Fetching your inbox…" />
        ) : tab === 'direct' ? (
          deliveries.length === 0 ? (
            <EmptyState
              title="No direct letters yet"
              body="When someone sends a letter to your username, it lands here for you to accept and open. Claim a username in Profile so people can find you."
              action={<LinkButton href="/profile">Go to Profile</LinkButton>}
            />
          ) : (
            <div className="space-y-3">
              {deliveries.map((d) => (
                <Card key={d.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-serif text-lg font-semibold text-burgundy-dark">
                        {d.anonymous
                          ? 'An anonymous letter'
                          : `Letter from ${d.letters?.owner_id ? senderNames[d.letters.owner_id] || 'a Letters user' : 'a Letters user'}`}
                      </p>
                      <p className="text-xs text-stone-500">
                        {fmtDateTime(d.sent_at)}
                        {d.letters?.recipient_name ? ` · addressed to ${d.letters.recipient_name}` : ''}
                        {d.opened_at ? ` · opened ${fmtDateTime(d.opened_at)}` : ''}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${
                      d.state === 'pending' ? 'bg-gold/25 text-burgundy-dark'
                        : d.state === 'blocked' ? 'bg-red-100 text-red-800'
                          : d.state === 'opened' ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-200 text-stone-700'
                    }`}>
                      {d.state}
                    </span>
                  </div>
                  {d.state !== 'blocked' ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {d.state === 'pending' ? (
                        <Button type="button" variant="secondary" disabled={busyId === d.id}
                          onClick={() => setState(d, 'accepted')}>
                          <Check size={15} /> Accept
                        </Button>
                      ) : null}
                      <Button type="button" disabled={busyId === d.id} onClick={() => openDelivery(d)}>
                        <MailOpen size={15} /> {d.state === 'opened' ? 'Open again' : 'Open letter'}
                      </Button>
                      <Button type="button" variant="ghost" className="text-red-700"
                        disabled={busyId === d.id} onClick={() => block(d)}>
                        <Ban size={15} /> Block sender
                      </Button>
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-stone-500">Blocked. Manage your block list in <Link href="/profile" className="underline">Profile</Link>.</p>
                  )}
                </Card>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-3">
            {repliesSetup ? (
              <Notice kind="warn">
                Replies cannot be read yet: the replies table has no owner-read policy in the
                current migration. Replies sent on your letter links are stored safely and will
                appear here once the policy/RPC migration lands.
              </Notice>
            ) : null}
            {replies.length === 0 && !repliesSetup ? (
              <EmptyState
                title="No replies yet"
                body="When someone replies on your letter link, their reply shows up here."
                action={<LinkButton href="/write"><PenLine size={16} /> Write a letter</LinkButton>}
              />
            ) : (
              replies.map((r) => (
                <Card key={r.id}>
                  <p className="flex items-center gap-2 text-sm font-semibold text-burgundy-dark">
                    <MessageCircleReply size={16} className="text-gold" />
                    {r.sender_name || r.recipient_name || 'Someone'} replied
                    {r.recipient_name ? <span className="font-normal text-stone-500">to your letter for {r.recipient_name}</span> : null}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap font-serif leading-relaxed">{r.message}</p>
                  <p className="mt-2 text-xs text-stone-500">{fmtDateTime(r.created_at)}</p>
                </Card>
              ))
            )}
          </div>
        )}
      </div>
    </PageShell>
  );
}
