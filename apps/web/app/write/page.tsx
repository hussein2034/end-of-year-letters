'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Sparkles, ImagePlus, Trash2, Copy, Share2, Send, Save, Eye, Search, Check,
} from 'lucide-react';
import {
  Button, Card, Field, Notice, PageShell, SetupNotice, Spinner,
} from '@/components/ui';
import OpeningReveal from '@/components/OpeningReveal';
import { useAuth } from '@/components/useAuth';
import { createClient } from '@/lib/supabase/client';
import {
  createLetterLink, saveLetter, searchProfiles, sendDirect, signedPhotoUrl, syncPhotos,
  type PhotoDraft,
} from '@/lib/letters';
import { BUSINESS_TEMPLATES, MAX_PHOTOS, OPENING_STYLES, TONES } from '@/lib/constants';
import { copyText, friendlyError } from '@/lib/helpers';
import type { OpeningStyle, Profile } from '@/lib/types';

function WriteForm() {
  const router = useRouter();
  const params = useSearchParams();
  const editId = params.get('edit');
  const { loading, user, profile, setupPending } = useAuth(true);

  const [letterId, setLetterId] = useState<string | undefined>(editId || undefined);
  const [recipient, setRecipient] = useState('');
  const [message, setMessage] = useState('');
  const [style, setStyle] = useState<OpeningStyle>(
    (OPENING_STYLES.find((s) => s.key === params.get('style'))?.key as OpeningStyle) || 'wax',
  );
  const [photos, setPhotos] = useState<PhotoDraft[]>([]);
  const [expiryDays, setExpiryDays] = useState<string>('never');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [loadedEdit, setLoadedEdit] = useState(!editId);
  const fileRef = useRef<HTMLInputElement>(null);

  // AI
  const [tones, setTones] = useState<string[]>([]);
  const [aiContext, setAiContext] = useState('');
  const [aiDraft, setAiDraft] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  // Direct send
  const [usernameQuery, setUsernameQuery] = useState(params.get('to') || '');
  const [results, setResults] = useState<Profile[]>([]);
  const [selected, setSelected] = useState<Profile | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [directSent, setDirectSent] = useState<string | null>(null);

  const templateKey = params.get('template');
  useEffect(() => {
    if (!templateKey || editId) return;
    const t = BUSINESS_TEMPLATES.find((x) => x.key === templateKey);
    if (t && !message) {
      setMessage(t.body.replaceAll('{{name}}', recipient || 'there').replaceAll('{{business}}', profile?.display_name || 'our team'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateKey]);

  useEffect(() => {
    if (!editId || !user) return;
    (async () => {
      const sb = createClient();
      const { data, error: err } = await sb
        .from('letters').select('*').eq('id', editId).eq('owner_id', user.id).maybeSingle();
      if (err || !data) {
        setError(err ? friendlyError(err) : 'That letter was not found in your account.');
        setLoadedEdit(true);
        return;
      }
      setRecipient(data.recipient_name || '');
      setMessage(data.message || '');
      setStyle((data.opening_style as OpeningStyle) || 'wax');
      const { data: rows } = await sb
        .from('letter_photos').select('*').eq('letter_id', editId).order('sort_order');
      const drafts: PhotoDraft[] = [];
      for (const r of rows || []) {
        drafts.push({
          key: r.id, existingId: r.id, storagePath: r.storage_path,
          caption: r.caption || '', note: r.note || '',
          previewUrl: (await signedPhotoUrl(sb, r.storage_path)) || undefined,
        });
      }
      setPhotos(drafts);
      setLoadedEdit(true);
    })();
  }, [editId, user]);

  const activePhotos = useMemo(() => photos.filter((p) => !p.removed), [photos]);

  function validate(): string | null {
    if (!recipient.trim()) return 'Who is this letter for? Add the recipient name — they will type it to open the letter.';
    if (recipient.trim().length > 80) return 'Recipient name is too long (80 characters max).';
    if (!message.trim()) return 'Write your message first (or use the AI draft below).';
    if (message.length > 20000) return 'Message is too long (20,000 characters max).';
    return null;
  }

  async function persist(status: 'draft' | 'published') {
    if (!user) throw new Error('Please log in again.');
    const sb = createClient();
    const letter = await saveLetter(sb, {
      id: letterId, ownerId: user.id, recipientName: recipient, message,
      openingStyle: style, status,
      isBusiness: Boolean(templateKey), templateKey: templateKey || null,
    });
    setLetterId(letter.id);
    const warnings = await syncPhotos(sb, user.id, letter.id, photos);
    if (warnings.length) setNotice(warnings.join(' '));
    // Refresh photo state so re-saving does not re-upload the same files.
    const { data: rows } = await sb
      .from('letter_photos').select('*').eq('letter_id', letter.id).order('sort_order');
    if (rows) {
      setPhotos(rows.map((r: { id: string; storage_path: string | null; caption: string | null; note: string | null }) => ({
        key: r.id, existingId: r.id, storagePath: r.storage_path,
        caption: r.caption || '', note: r.note || '',
        previewUrl: photos.find((p) => p.existingId === r.id)?.previewUrl,
      })));
    }
    return letter;
  }

  async function onSaveDraft() {
    const v = validate();
    if (v) { setError(v); return; }
    setBusy('draft'); setError(null); setNotice(null);
    try {
      await persist('draft');
      setNotice('Draft saved. Find it any time under Letters.');
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusy(null); }
  }

  async function onPublish() {
    const v = validate();
    if (v) { setError(v); return; }
    setBusy('publish'); setError(null); setNotice(null); setShareUrl(null);
    try {
      const letter = await persist('published');
      const days = expiryDays === 'never' ? null : Number(expiryDays);
      const { url } = await createLetterLink(createClient(), letter.id, days);
      setShareUrl(url);
      setNotice('Letter published. Anyone with this link can open it by typing the recipient name exactly as you wrote it.');
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusy(null); }
  }

  async function onSearchPeople() {
    setError(null);
    try {
      const found = await searchProfiles(createClient(), usernameQuery);
      setResults(found.filter((p) => p.id !== user?.id));
      if (!found.length) setNotice('No public profile matched that username. They may be private, or have not claimed a username yet.');
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  async function onSendDirect() {
    const v = validate();
    if (v) { setError(v); return; }
    if (!selected) { setError('Search for and select the person to send to first.'); return; }
    if (selected.allow_direct_letters === false || selected.direct_from === 'nobody') {
      setError(`@${selected.username || 'this user'} is not accepting direct letters.`); return;
    }
    if (anonymous && selected.allow_anonymous_direct === false) {
      setError(`@${selected.username || 'this user'} does not accept anonymous letters. Send it named instead.`); return;
    }
    setBusy('direct'); setError(null); setNotice(null); setDirectSent(null);
    try {
      const letter = await persist('published');
      await sendDirect(createClient(), letter.id, selected.id, anonymous);
      setDirectSent(
        `Sent ${anonymous ? 'anonymously ' : ''}to @${selected.username || selected.display_name || 'them'}. ` +
        'It will appear in their inbox to accept and open.',
      );
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusy(null); }
  }

  async function onAiDraft() {
    if (tones.length === 0) { setError('Pick 1–4 tones for the AI draft first.'); return; }
    setBusy('ai'); setError(null); setAiNotice(null); setAiDraft(null);
    try {
      const res = await fetch('/api/ai/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipient, context: aiContext, tones, existing: message }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'AI drafting failed.');
      setAiDraft(String(json.draft || ''));
      if (json.notice) setAiNotice(String(json.notice));
      else if (json.source === 'gemini') setAiNotice('AI draft ready — edit it before sealing. It is not sent anywhere until you publish.');
    } catch (e) {
      setError(friendlyError(e, 'AI drafting failed. You can still write the letter yourself.'));
    } finally { setBusy(null); }
  }

  function onPickPhotos(files: FileList | null) {
    if (!files) return;
    const room = MAX_PHOTOS - activePhotos.length;
    if (room <= 0) { setError(`You can add up to ${MAX_PHOTOS} photos.`); return; }
    const picked = Array.from(files).slice(0, room);
    const tooBig = picked.find((f) => f.size > 10 * 1024 * 1024);
    if (tooBig) { setError(`"${tooBig.name}" is over 10 MB. Please pick a smaller photo.`); return; }
    setPhotos((prev) => [
      ...prev,
      ...picked.map((file, i) => ({
        key: `${Date.now()}-${i}-${file.name}`, file,
        previewUrl: URL.createObjectURL(file), caption: '', note: '',
      })),
    ]);
    if (fileRef.current) fileRef.current.value = '';
  }

  if (loading || !loadedEdit) return <Spinner label="Loading the writing desk…" />;

  return (
    <PageShell
      title={editId ? 'Edit your letter' : 'Write a letter'}
      subtitle="Seal it, then share the link or send it direct to a username."
      wide
    >
      <div className="space-y-5">
        {setupPending ? <SetupNotice /> : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
        {notice ? <Notice kind="success">{notice}</Notice> : null}
        {directSent ? <Notice kind="success">{directSent}</Notice> : null}

        <Card>
          <div className="space-y-4">
            <Field
              label="Recipient name" value={recipient} maxLength={80}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="e.g. Adaeze"
              hint="They type this name to open the letter — spell it the way they will."
            />
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-burgundy-dark">Your message</span>
              <textarea
                className="field min-h-56 font-serif text-base leading-relaxed"
                value={message} maxLength={20000}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={'Dear …\n\nWrite from the heart. Line breaks are kept exactly as you type them.'}
              />
              <span className="mt-1 block text-right text-xs text-stone-500">{message.length} / 20,000</span>
            </label>

            <div>
              <p className="mb-2 text-sm font-medium text-burgundy-dark">Opening style</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:gap-3">
                {OPENING_STYLES.map((s) => (
                  <button
                    key={s.key} type="button" onClick={() => setStyle(s.key)}
                    aria-pressed={style === s.key}
                    className={`rounded-2xl border px-3 py-3 text-left transition ${
                      style === s.key
                        ? 'border-burgundy bg-burgundy text-white shadow'
                        : 'border-burgundy/20 bg-white/80 hover:border-burgundy/50'
                    }`}
                  >
                    <span className="block text-sm font-semibold">{s.label}</span>
                    <span className={`mt-0.5 block text-xs ${style === s.key ? 'text-cream/80' : 'text-stone-500'}`}>
                      {s.blurb}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-burgundy-dark">
            <Sparkles size={20} className="text-gold" /> AI draft — blend 1–4 tones
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Pick up to four of the thirty tones, add what you want to say, and get a draft to edit.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {TONES.map((tone) => {
              const active = tones.includes(tone);
              return (
                <button
                  key={tone} type="button" aria-pressed={active}
                  onClick={() =>
                    setTones((prev) =>
                      active ? prev.filter((t) => t !== tone)
                        : prev.length >= 4 ? prev : [...prev, tone],
                    )
                  }
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active ? 'border-burgundy bg-burgundy text-white' : 'border-burgundy/25 bg-white/80 text-burgundy hover:border-burgundy'
                  } ${!active && tones.length >= 4 ? 'opacity-40' : ''}`}
                >
                  {tone}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-stone-500">{tones.length} / 4 tones selected{tones.length ? `: ${tones.join(' + ')}` : ''}</p>
          <label className="mt-3 block">
            <span className="mb-1 block text-sm font-medium text-burgundy-dark">What do you want to say? (optional)</span>
            <textarea
              className="field min-h-20" value={aiContext} maxLength={2000}
              onChange={(e) => setAiContext(e.target.value)}
              placeholder="e.g. Thank her for helping me through my final year, mention the library nights, wish her well in her new job…"
            />
          </label>
          <Button type="button" variant="secondary" disabled={busy === 'ai' || tones.length === 0}
            onClick={onAiDraft} className="mt-3">
            <Sparkles size={16} /> {busy === 'ai' ? 'Drafting…' : 'Draft with AI'}
          </Button>
          {aiNotice ? <div className="mt-3"><Notice kind="info">{aiNotice}</Notice></div> : null}
          {aiDraft ? (
            <div className="mt-4 rounded-2xl border border-gold/50 bg-[#fffdf5] p-4">
              <p className="whitespace-pre-wrap font-serif leading-relaxed">{aiDraft}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button type="button" onClick={() => { setMessage(aiDraft); setAiDraft(null); }}>
                  <Check size={16} /> Use this draft
                </Button>
                <Button type="button" variant="secondary"
                  onClick={() => { setMessage((m) => (m.trim() ? `${m.trim()}\n\n${aiDraft}` : aiDraft)); setAiDraft(null); }}>
                  Append to my message
                </Button>
                <Button type="button" variant="ghost" onClick={() => setAiDraft(null)}>Discard</Button>
              </div>
            </div>
          ) : null}
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-burgundy-dark">
            <ImagePlus size={20} className="text-gold" /> Memory book photos ({activePhotos.length}/{MAX_PHOTOS})
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Up to five photos with a caption and a note each. Photos are erased 24 hours after
            the letter is opened; the message stays.
          </p>
          <input
            ref={fileRef} type="file" accept="image/*" multiple className="hidden"
            onChange={(e) => onPickPhotos(e.target.files)}
          />
          <Button type="button" variant="secondary" className="mt-3"
            disabled={activePhotos.length >= MAX_PHOTOS}
            onClick={() => fileRef.current?.click()}>
            <ImagePlus size={16} /> Add photos
          </Button>
          <div className="mt-4 space-y-4">
            {activePhotos.map((p, idx) => (
              <div key={p.key} className="flex gap-3 rounded-2xl border border-burgundy/10 bg-white/70 p-3">
                {p.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.previewUrl} alt={p.caption || `Photo ${idx + 1}`}
                    className="h-24 w-24 shrink-0 rounded-xl object-cover" />
                ) : (
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-stone-200 text-xs text-stone-500">
                    No preview
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    className="field" placeholder="Caption (e.g. That night in Ilorin)"
                    value={p.caption} maxLength={160}
                    onChange={(e) => setPhotos((prev) => prev.map((x) => x.key === p.key ? { ...x, caption: e.target.value } : x))}
                  />
                  <input
                    className="field" placeholder="Note for this photo (optional)"
                    value={p.note} maxLength={500}
                    onChange={(e) => setPhotos((prev) => prev.map((x) => x.key === p.key ? { ...x, note: e.target.value } : x))}
                  />
                </div>
                <button
                  type="button" aria-label={`Remove photo ${idx + 1}`}
                  className="self-start rounded-full p-2 text-red-700 hover:bg-red-50"
                  onClick={() => setPhotos((prev) =>
                    p.existingId
                      ? prev.map((x) => x.key === p.key ? { ...x, removed: true } : x)
                      : prev.filter((x) => x.key !== p.key),
                  )}
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="font-serif text-xl font-semibold text-burgundy-dark">Send it</h2>
          <div className="mt-4 grid gap-5 md:grid-cols-2 lg:gap-8">
            <div className="rounded-2xl border border-burgundy/10 bg-white/60 p-4">
              <h3 className="font-semibold text-burgundy-dark">Publish a share link</h3>
              <p className="mt-1 text-sm text-stone-600">
                Anyone with the link opens it by typing the recipient name. Only a hash of the
                link is stored, so copy it now — you can always mint a fresh link later.
              </p>
              <label className="mt-3 block">
                <span className="mb-1 block text-sm font-medium">Link expiry</span>
                <select className="field" value={expiryDays} onChange={(e) => setExpiryDays(e.target.value)}>
                  <option value="never">Never expires</option>
                  <option value="7">Expires in 7 days</option>
                  <option value="30">Expires in 30 days</option>
                  <option value="90">Expires in 90 days</option>
                </select>
              </label>
              <Button type="button" disabled={busy !== null} onClick={onPublish} className="mt-3 w-full py-3">
                <LinkIcon /> {busy === 'publish' ? 'Publishing…' : 'Publish & get link'}
              </Button>
              {shareUrl ? (
                <div className="mt-3 space-y-2">
                  <div className="break-all rounded-xl bg-burgundy/5 px-3 py-2 text-sm font-medium text-burgundy">
                    {shareUrl}
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="secondary" className="flex-1"
                      onClick={async () => setNotice(await copyText(shareUrl) ? 'Link copied.' : 'Copy failed — long-press the link to copy it.')}>
                      <Copy size={15} /> Copy link
                    </Button>
                    <Button type="button" variant="secondary" className="flex-1"
                      onClick={async () => {
                        if (navigator.share) {
                          await navigator.share({ title: 'A sealed letter for you', url: shareUrl }).catch(() => undefined);
                        } else {
                          setNotice(await copyText(shareUrl) ? 'Link copied — paste it anywhere to share.' : 'Sharing is not available here; copy the link instead.');
                        }
                      }}>
                      <Share2 size={15} /> Share
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="rounded-2xl border border-burgundy/10 bg-white/60 p-4">
              <h3 className="font-semibold text-burgundy-dark">Send direct to a username</h3>
              <p className="mt-1 text-sm text-stone-600">
                Lands in their Letters inbox. Send named, or anonymously if they allow it.
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  className="field" placeholder="@username" value={usernameQuery}
                  onChange={(e) => { setUsernameQuery(e.target.value); setSelected(null); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void onSearchPeople(); } }}
                />
                <Button type="button" variant="secondary" onClick={onSearchPeople}>
                  <Search size={16} /> Find
                </Button>
              </div>
              {results.length ? (
                <ul className="mt-2 space-y-1">
                  {results.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => setSelected(p)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-sm ${
                          selected?.id === p.id ? 'border-burgundy bg-burgundy/5' : 'border-stone-200 bg-white'
                        }`}
                      >
                        <span>
                          <span className="font-semibold text-burgundy-dark">{p.display_name || 'Letters user'}</span>{' '}
                          <span className="text-stone-500">@{p.username || '—'}</span>
                          {p.allow_direct_letters === false ? (
                            <span className="ml-2 text-xs text-red-700">not accepting direct letters</span>
                          ) : null}
                        </span>
                        {selected?.id === p.id ? <Check size={16} className="text-burgundy" /> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)}
                  className="h-4 w-4 accent-[#6b1229]" />
                Send anonymously (they will not see your name)
              </label>
              <Button type="button" disabled={busy !== null || !selected} onClick={onSendDirect} className="mt-3 w-full py-3">
                <Send size={16} /> {busy === 'direct' ? 'Sending…' : selected ? `Send to @${selected.username || 'them'}` : 'Select a person to send'}
              </Button>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button type="button" variant="secondary" disabled={busy !== null} onClick={onSaveDraft}>
              <Save size={16} /> {busy === 'draft' ? 'Saving…' : 'Save draft'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setShowPreview((s) => !s)}>
              <Eye size={16} /> {showPreview ? 'Hide preview' : 'Preview opening'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => router.push('/letters')}>
              Go to my letters
            </Button>
          </div>
          <p className="mt-3 text-xs text-stone-500">
            No username yet for direct sends?{' '}
            <Link href="/profile" className="underline">Claim yours in Profile</Link>.
          </p>
        </Card>

        {showPreview ? (
          <Card>
            <h2 className="mb-2 text-center font-serif text-xl font-semibold text-burgundy-dark">
              How {recipient.trim() || 'they'} will open it
            </h2>
            <OpeningReveal
              key={`${style}-${recipient}`}
              style={style}
              recipientName={recipient.trim() || 'Friend'}
              senderLabel={anonymous ? 'From someone who cares' : `From ${profile?.display_name || 'you'}`}
            >
              <div className="mx-auto max-w-md rounded-2xl bg-[#fffdf5] p-6 shadow">
                <p className="whitespace-pre-wrap font-serif leading-relaxed">{message || 'Your message will appear here…'}</p>
                {activePhotos.length ? (
                  <div className="memory-shelf mt-5 flex gap-3 overflow-x-auto pb-2">
                    {activePhotos.map((p, i) => (
                      <figure key={p.key} className="w-44 shrink-0">
                        {p.previewUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.previewUrl} alt={p.caption || `Photo ${i + 1}`} className="h-44 w-44 rounded-xl object-cover" />
                        ) : null}
                        {p.caption ? <figcaption className="mt-1 text-center text-xs font-medium">{p.caption}</figcaption> : null}
                        {p.note ? <p className="text-center text-xs text-stone-500">{p.note}</p> : null}
                      </figure>
                    ))}
                  </div>
                ) : null}
              </div>
            </OpeningReveal>
          </Card>
        ) : null}
      </div>
    </PageShell>
  );
}

function LinkIcon() {
  return <Share2 size={16} />;
}

export default function WritePage() {
  return (
    <Suspense fallback={<Spinner label="Loading the writing desk…" />}>
      <WriteForm />
    </Suspense>
  );
}
