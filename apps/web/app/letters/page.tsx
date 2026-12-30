'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  PenLine, Inbox, Copy, Trash2, Pencil, Ban, RefreshCw, Eye, Clock3, Briefcase,
} from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, LinkButton, Notice, PageShell, SearchField, SetupNotice, Spinner,
} from '@/components/ui';
import { useAuth } from '@/components/useAuth';
import { createClient } from '@/lib/supabase/client';
import { createLetterLink } from '@/lib/letters';
import { copyText, fmtDate, fmtDateTime, friendlyError, isSetupError } from '@/lib/helpers';
import type { Letter, LetterLink } from '@/lib/types';

type Filter = 'all' | 'draft' | 'published' | 'revoked' | 'business';

export default function LettersPage() {
  const { loading, user, setupPending } = useAuth(true);
  const [letters, setLetters] = useState<Letter[]>([]);
  const [links, setLinks] = useState<LetterLink[]>([]);
  const [replyCounts, setReplyCounts] = useState<Record<string, number>>({});
  const [fetching, setFetching] = useState(true);
  const [setup, setSetup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [freshLink, setFreshLink] = useState<{ letterId: string; url: string } | null>(null);
  const [expiryChoice, setExpiryChoice] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!user) return;
    setFetching(true);
    const sb = createClient();
    const { data, error: err } = await sb
      .from('letters').select('*').eq('owner_id', user.id).order('created_at', { ascending: false });
    if (err) {
      setSetup(isSetupError(err));
      if (!isSetupError(err)) setError(friendlyError(err));
      setFetching(false);
      return;
    }
    const rows = (data || []) as Letter[];
    setLetters(rows);
    if (rows.length) {
      const ids = rows.map((l) => l.id);
      const [{ data: linkRows }, { data: replyRows }] = await Promise.all([
        sb.from('letter_links').select('*').in('letter_id', ids).order('created_at', { ascending: false }),
        sb.from('replies').select('id,letter_id').in('letter_id', ids),
      ]);
      setLinks((linkRows || []) as LetterLink[]);
      const counts: Record<string, number> = {};
      (replyRows || []).forEach((r: { letter_id: string }) => {
        counts[r.letter_id] = (counts[r.letter_id] || 0) + 1;
      });
      setReplyCounts(counts);
    }
    setFetching(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => letters.filter((l) => {
    if (filter === 'business' && !l.is_business) return false;
    if (filter !== 'all' && filter !== 'business' && l.status !== filter) return false;
    if (search && !`${l.recipient_name} ${l.message}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }), [letters, filter, search]);

  function activeLinks(letterId: string): LetterLink[] {
    return links.filter(
      (lk) => lk.letter_id === letterId && !lk.revoked_at &&
        (!lk.expires_at || new Date(lk.expires_at).getTime() > Date.now()),
    );
  }

  async function publish(letter: Letter) {
    setBusyId(letter.id); setError(null); setNotice(null); setFreshLink(null);
    try {
      const sb = createClient();
      if (letter.status !== 'published') {
        const { error: err } = await sb.from('letters')
          .update({ status: 'published' })
          .eq('id', letter.id).eq('owner_id', user.id);
        if (err) throw err;
      }
      const choice = expiryChoice[letter.id] || 'never';
      const { url } = await createLetterLink(sb, letter.id, choice === 'never' ? null : Number(choice));
      setFreshLink({ letterId: letter.id, url });
      setNotice(`New link minted for ${letter.recipient_name}. Copy it now — only its hash is stored, so it cannot be shown again. Older links keep working until revoked or expired.`);
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusyId(null); }
  }

  async function revoke(letter: Letter) {
    if (!window.confirm(`Revoke "${letter.recipient_name}"? Every share link stops working immediately. You can re-publish later with a fresh link.`)) return;
    setBusyId(letter.id); setError(null);
    try {
      const sb = createClient();
      const { error: e1 } = await sb.from('letter_links')
        .update({ revoked_at: new Date().toISOString() })
        .eq('letter_id', letter.id).is('revoked_at', null);
      if (e1) throw e1;
      const { error: e2 } = await sb.from('letters')
        .update({ status: 'revoked' })
        .eq('id', letter.id).eq('owner_id', user.id);
      if (e2) throw e2;
      setNotice(`Revoked. Links to ${letter.recipient_name}'s letter no longer open.`);
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusyId(null); }
  }

  async function setExpiry(letter: Letter) {
    const choice = expiryChoice[letter.id] || 'never';
    const expiresAt = choice === 'never'
      ? null
      : new Date(Date.now() + Number(choice) * 24 * 60 * 60 * 1000).toISOString();
    setBusyId(letter.id); setError(null);
    try {
      const { error: err } = await createClient().from('letter_links')
        .update({ expires_at: expiresAt })
        .eq('letter_id', letter.id).is('revoked_at', null);
      if (err) throw err;
      setNotice(expiresAt
        ? `Active links for ${letter.recipient_name} now expire ${fmtDate(expiresAt)}.`
        : `Expiry removed for ${letter.recipient_name}'s active links.`);
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusyId(null); }
  }

  async function remove(letter: Letter) {
    if (!window.confirm(`Delete the letter to ${letter.recipient_name} forever? Its links, photos and replies go with it. This cannot be undone.`)) return;
    setBusyId(letter.id); setError(null);
    try {
      const sb = createClient();
      const { data: photoRows } = await sb.from('letter_photos')
        .select('storage_path').eq('letter_id', letter.id);
      const paths = (photoRows || [])
        .map((p: { storage_path: string | null }) => p.storage_path)
        .filter(Boolean) as string[];
      if (paths.length) await sb.storage.from('letter-photos').remove(paths).catch(() => undefined);
      const { error: err } = await sb.from('letters').delete()
        .eq('id', letter.id).eq('owner_id', user.id);
      if (err) throw err;
      setNotice(`Letter to ${letter.recipient_name} deleted.`);
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusyId(null); }
  }

  if (loading) return <Spinner label="Loading your letters…" />;

  return (
    <PageShell eyebrow="Your desk" title="My letters" subtitle="Drafts, published letters, links and replies — all in one place." wide>
      <div className="space-y-4">
        {setupPending || setup ? <SetupNotice /> : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
        {notice ? <Notice kind="success">{notice}</Notice> : null}

        <div className="flex flex-wrap items-center gap-2">
          <LinkButton href="/write"><PenLine size={16} /> New letter</LinkButton>
          <LinkButton href="/inbox" variant="secondary"><Inbox size={16} /> Inbox & replies</LinkButton>
          <div className="ml-auto flex flex-wrap gap-1.5">
            {(['all', 'draft', 'published', 'revoked', 'business'] as Filter[]).map((f) => (
              <button
                key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f}
                className={`chip px-3.5 py-1.5 text-xs font-semibold capitalize ${
                  filter === f ? 'chip-active' : ''
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <SearchField
          label="Search your letters"
          placeholder="Search by recipient or words in the letter…"
          value={search} onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch('')}
        />

        {fetching ? (
          <Spinner label="Fetching letters…" />
        ) : visible.length === 0 ? (
          <EmptyState
            title={letters.length ? 'Nothing matches that filter' : 'No letters yet'}
            body={letters.length
              ? 'Try a different filter or search.'
              : 'Your first sealed letter takes two minutes. Someone out there needs to hear it before the year ends.'}
            action={<LinkButton href="/write"><PenLine size={16} /> Write your first letter</LinkButton>}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:gap-6 xl:grid-cols-3">
            {visible.map((letter) => {
              const active = activeLinks(letter.id);
              const soonestExpiry = active
                .map((lk) => lk.expires_at).filter(Boolean)
                .sort()[0] as string | undefined;
              return (
                <Card key={letter.id} className="flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <span aria-hidden className="stamp h-11 w-11 shrink-0 text-lg">
                      {(letter.recipient_name || 'L').charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate font-serif text-xl font-semibold text-[#2A0D12]">
                        For {letter.recipient_name}
                      </h2>
                      <p className="text-xs text-ink-mute">
                        {fmtDate(letter.created_at)} · {letter.opening_style} opening
                        {letter.is_business ? ' · business' : ''}
                      </p>
                    </div>
                    <Badge variant={
                      letter.status === 'published' ? 'success'
                        : letter.status === 'revoked' ? 'danger' : 'neutral'
                    }>
                      {letter.status}
                    </Badge>
                  </div>
                  <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm text-ink-soft">
                    {letter.message || '(empty draft)'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-mute">
                    <span className="inline-flex items-center gap-1">
                      <Eye size={13} /> {letter.opened_at ? `Opened ${fmtDateTime(letter.opened_at)}` : 'Not opened yet'}
                    </span>
                    <span>{active.length} active link{active.length === 1 ? '' : 's'}</span>
                    {soonestExpiry ? (
                      <span className="inline-flex items-center gap-1"><Clock3 size={13} /> expires {fmtDate(soonestExpiry)}</span>
                    ) : null}
                    <Link href="/inbox" className="font-medium text-burgundy underline">
                      {replyCounts[letter.id] || 0} repl{(replyCounts[letter.id] || 0) === 1 ? 'y' : 'ies'}
                    </Link>
                    {letter.is_business ? (
                      <span className="inline-flex items-center gap-1"><Briefcase size={13} /> {letter.template_key || 'business letter'}</span>
                    ) : null}
                  </div>

                  {freshLink?.letterId === letter.id ? (
                    <div className="mt-3 space-y-2">
                      <div className="glass-soft break-all rounded-[12px] px-3 py-2.5 text-sm font-semibold text-[#5A0F1E]">
                        {freshLink.url}
                      </div>
                      <Button type="button" variant="secondary" className="w-full"
                        onClick={async () => setNotice(await copyText(freshLink.url) ? 'Link copied.' : 'Copy failed — long-press the link.')}>
                        <Copy size={15} /> Copy link
                      </Button>
                    </div>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-burgundy/10 pt-4">
                    <LinkButton href={`/write?edit=${letter.id}`} variant="secondary">
                      <Pencil size={14} /> Edit
                    </LinkButton>
                    <Button type="button" disabled={busyId === letter.id} onClick={() => publish(letter)}>
                      <RefreshCw size={14} />
                      {letter.status === 'published' ? 'New link' : letter.status === 'revoked' ? 'Re-publish' : 'Publish'}
                    </Button>
                    {letter.status === 'published' ? (
                      <Button type="button" variant="ghost" disabled={busyId === letter.id} onClick={() => revoke(letter)}>
                        <Ban size={14} /> Revoke
                      </Button>
                    ) : null}
                    <Button type="button" variant="ghost" className="text-burgundy"
                      disabled={busyId === letter.id} onClick={() => remove(letter)}>
                      <Trash2 size={14} /> Delete
                    </Button>
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-xs">
                    <label className="text-ink-mute" htmlFor={`expiry-${letter.id}`}>Link expiry:</label>
                    <select
                      id={`expiry-${letter.id}`} className="field w-auto py-1.5 text-xs"
                      value={expiryChoice[letter.id] || 'never'}
                      onChange={(e) => setExpiryChoice((prev) => ({ ...prev, [letter.id]: e.target.value }))}
                    >
                      <option value="never">Never</option>
                      <option value="7">7 days</option>
                      <option value="30">30 days</option>
                      <option value="90">90 days</option>
                    </select>
                    <Button type="button" variant="ghost" className="px-2 py-1 text-xs"
                      disabled={busyId === letter.id || active.length === 0}
                      onClick={() => setExpiry(letter)}>
                      Apply to active links
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </PageShell>
  );
}
