'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell, BellOff, LogOut, Search, ShieldBan, Trash2, KeyRound, AtSign,
} from 'lucide-react';
import {
  Button, Card, Field, Notice, PageShell, PasswordField, SetupNotice, Spinner, Toggle,
} from '@/components/ui';
import { useAuth } from '@/components/useAuth';
import ThemeToggle from '@/components/ThemeToggle';
import { createClient } from '@/lib/supabase/client';
import { searchProfiles } from '@/lib/letters';
import {
  USERNAME_RE, fmtDateTime, friendlyError, isSetupError, urlBase64ToUint8Array,
} from '@/lib/helpers';
import { DEVELOPER_EMAIL } from '@/lib/constants';
import type { AppNotification, Profile } from '@/lib/types';

/* eslint-disable @typescript-eslint/no-explicit-any */

export default function ProfilePage() {
  const router = useRouter();
  const { loading, user, profile, setupPending, reload } = useAuth(true);

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [username, setUsername] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [allowDirect, setAllowDirect] = useState(true);
  const [allowAnon, setAllowAnon] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [stats, setStats] = useState({ total: 0, published: 0, opened: 0 });
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [blocks, setBlocks] = useState<{ blocked_id: string; label: string }[]>([]);

  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<Profile[]>([]);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const [pushState, setPushState] = useState<'unknown' | 'unsupported' | 'no-vapid' | 'off' | 'on' | 'denied'>('unknown');

  useEffect(() => {
    if (!profile || hydrated) return;
    setDisplayName(profile.display_name || '');
    setBio(profile.bio || '');
    setUsername(profile.username || '');
    setVisibility(profile.visibility || 'public');
    setAllowDirect(profile.allow_direct_letters !== false);
    setAllowAnon(profile.allow_anonymous_direct !== false);
    setHydrated(true);
  }, [profile, hydrated]);

  const loadExtras = useCallback(async () => {
    if (!user) return;
    const sb = createClient();
    const [{ data: letters }, { data: notifs }, { data: blockRows }] = await Promise.all([
      sb.from('letters').select('id,status,opened_at').eq('owner_id', user.id),
      sb.from('notifications').select('*').eq('user_id', user.id)
        .order('created_at', { ascending: false }).limit(30),
      sb.from('blocks').select('*').eq('blocker_id', user.id),
    ]);
    if (letters) {
      setStats({
        total: letters.length,
        published: letters.filter((l: any) => l.status === 'published').length,
        opened: letters.filter((l: any) => l.opened_at).length,
      });
    }
    setNotifications((notifs || []) as AppNotification[]);
    const rows = (blockRows || []) as { blocked_id: string }[];
    if (rows.length) {
      const { data: profiles } = await sb.from('public_profiles')
        .select('id,display_name,username').in('id', rows.map((b) => b.blocked_id));
      const labels = new Map<string, string>((profiles || []).map((p: any) => [
        p.id as string,
        (p.username ? `@${p.username}` : p.display_name || 'Letters user') as string,
      ]));
      setBlocks(rows.map((b) => ({ blocked_id: b.blocked_id, label: labels.get(b.blocked_id) || 'Letters user' })));
    } else {
      setBlocks([]);
    }
  }, [user]);

  useEffect(() => { void loadExtras(); }, [loadExtras]);

  useEffect(() => {
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        setPushState('unsupported');
        return;
      }
      if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) { setPushState('no-vapid'); return; }
      if (Notification.permission === 'denied') { setPushState('denied'); return; }
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        setPushState(sub ? 'on' : 'off');
      } catch {
        setPushState('off');
      }
    })();
  }, []);

  async function saveProfile() {
    const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');
    if (cleanUsername && !USERNAME_RE.test(cleanUsername)) {
      setError('Username must be 3–24 characters: lowercase letters, numbers, dots or underscores, starting with a letter or number.');
      return;
    }
    setBusy('profile'); setError(null); setNotice(null);
    try {
      const sb = createClient();
      // Username changes go through the atomic claim/release RPCs (30-day
      // hold on released names); profiles.username is not client-writable.
      if (cleanUsername && cleanUsername !== profile?.username) {
        const { data, error: claimErr } = await sb.rpc('claim_username', { p_username: cleanUsername });
        if (claimErr) throw claimErr;
        if (data && data.ok === false) {
          setError(
            data.error === 'username_taken'
              ? `@${cleanUsername} is already taken. Try another username.`
              : data.error === 'username_on_hold'
                ? `@${cleanUsername} was recently released and is on hold${data.hold_until ? ` until ${new Date(data.hold_until).toLocaleDateString()}` : ''}. Try another username.`
                : data.error === 'invalid_username'
                  ? 'That username is not valid. Use 3–24 lowercase letters, numbers, dots or underscores.'
                  : 'That username could not be claimed. Please try again.',
          );
          setBusy(null);
          return;
        }
      } else if (!cleanUsername && profile?.username) {
        const { data, error: relErr } = await sb.rpc('release_username');
        if (relErr) throw relErr;
        if (data && data.ok === false) throw new Error('Your username could not be released.');
      }
      const { error: err } = await sb.from('profiles').update({
        display_name: displayName.trim() || null,
        bio: bio.trim(),
        visibility,
        allow_direct_letters: allowDirect,
        allow_anonymous_direct: allowAnon,
        direct_from: allowDirect ? 'everyone' : 'nobody',
      }).eq('id', user.id);
      if (err) throw err;
      setNotice(cleanUsername
        ? `Profile saved. People can now send letters direct to @${cleanUsername}.`
        : 'Profile saved. Claim a username so people can send you letters direct.');
      await reload();
    } catch (e) {
      setError(/duplicate|unique/i.test(String((e as any)?.message || ''))
        ? 'That username was just taken by someone else. Try another.'
        : friendlyError(e));
    } finally { setBusy(null); }
  }

  async function onSearch() {
    setError(null);
    try {
      const found = await searchProfiles(createClient(), searchQ);
      setSearchResults(found.filter((p) => p.id !== user.id));
      if (!found.length) setNotice('No public profiles matched that search.');
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  async function markRead(id?: string) {
    const sb = createClient();
    const patch = { read_at: new Date().toISOString() };
    const query = id
      ? sb.from('notifications').update(patch).eq('id', id).eq('user_id', user.id)
      : sb.from('notifications').update(patch).eq('user_id', user.id).is('read_at', null);
    const { error: err } = await query;
    if (err) { setError(friendlyError(err)); return; }
    await loadExtras();
  }

  async function unblock(blockedId: string) {
    const { error: err } = await createClient().from('blocks')
      .delete().eq('blocker_id', user.id).eq('blocked_id', blockedId);
    if (err) { setError(friendlyError(err)); return; }
    setNotice('Unblocked. They can send you direct letters again (subject to your settings above).');
    await loadExtras();
  }

  async function enablePush() {
    const vapid = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapid) { setPushState('no-vapid'); return; }
    setBusy('push'); setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setPushState(permission === 'denied' ? 'denied' : 'off');
        setError('Notification permission was not granted, so push stays off.');
        return;
      }
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        // Cast: TS lib types want BufferSource; a Uint8Array view is valid at runtime.
        applicationServerKey: urlBase64ToUint8Array(vapid) as BufferSource,
      });
      const json = sub.toJSON() as any;
      const { error: err } = await createClient().from('push_subscriptions').upsert(
        { user_id: user.id, endpoint: sub.endpoint, keys: json.keys || {} },
        { onConflict: 'endpoint' },
      );
      if (err) throw err;
      setPushState('on');
      setNotice('Push notifications on. You will be notified when a direct letter arrives.');
    } catch (e) {
      setError(friendlyError(e, 'Could not enable push on this device.'));
    } finally { setBusy(null); }
  }

  async function disablePush() {
    setBusy('push'); setError(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await createClient().from('push_subscriptions')
          .delete().eq('endpoint', sub.endpoint).eq('user_id', user.id);
        await sub.unsubscribe();
      }
      setPushState('off');
      setNotice('Push notifications off on this device.');
    } catch (e) {
      setError(friendlyError(e));
    } finally { setBusy(null); }
  }

  async function changePassword() {
    if (newPassword.length < 8) { setError('New password must be at least 8 characters.'); return; }
    if (newPassword !== confirmPassword) { setError('Passwords do not match.'); return; }
    setBusy('password'); setError(null);
    const { error: err } = await createClient().auth.updateUser({ password: newPassword });
    setBusy(null);
    if (err) { setError(friendlyError(err)); return; }
    setNewPassword(''); setConfirmPassword('');
    setNotice('Password changed.');
  }

  async function requestDeleteAccount() {
    if (deleteConfirm.trim() !== 'DELETE') {
      setError('Type DELETE to confirm the account deletion request.');
      return;
    }
    setBusy('delete'); setError(null);
    const sb = createClient();
    // Prefer a server RPC if the pending migration provides one.
    const { error: rpcErr } = await sb.rpc('delete_account');
    if (!rpcErr) {
      await sb.auth.signOut();
      router.replace('/');
      return;
    }
    if (!isSetupError(rpcErr)) {
      setBusy(null);
      setError(friendlyError(rpcErr));
      return;
    }
    // No server deletion RPC yet, and clients cannot insert notifications:
    // hand off to email honestly instead of pretending it was logged.
    setBusy(null);
    setNotice(
      'Automatic account deletion is not wired up on the server yet, so nothing has been ' +
      `deleted. Email ${DEVELOPER_EMAIL} from ${user.email} with the subject "Delete my ` +
      'Letters account" and your profile, letters and photos will be removed once ' +
      'processed. You can revoke letters and log out meanwhile.',
    );
  }

  async function logout() {
    await createClient().auth.signOut();
    router.replace('/');
    router.refresh();
  }

  if (loading) return <Spinner label="Loading your profile…" />;

  const unread = notifications.filter((n) => !n.read_at).length;

  return (
    <PageShell eyebrow="Profile" title="Your profile" subtitle={user?.email ? `Signed in as ${user.email}` : undefined}>
      <div className="space-y-5">
        {setupPending ? <SetupNotice /> : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
        {notice ? <Notice kind="success">{notice}</Notice> : null}

        <div className="grid grid-cols-3 gap-3 text-center">
          {[
            { label: 'Letters', value: stats.total },
            { label: 'Published', value: stats.published },
            { label: 'Opened', value: stats.opened },
          ].map((s) => (
            <Card key={s.label} className="py-4">
              <p className="font-serif text-3xl font-bold text-[#5A0F1E]">{s.value}</p>
              <p className="eyebrow">{s.label}</p>
            </Card>
          ))}
        </div>

        <Card>
          <p className="eyebrow">Appearance</p>
          <h2 className="mt-2 font-serif text-xl font-bold text-[#2A0D12]">Theme</h2>
          <p className="mt-1 text-[15px] text-ink-soft">Switch between the light and dark Letters desk.</p>
          <div className="mt-4"><ThemeToggle labelled /></div>
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-[#2A0D12]">
            <AtSign size={20} className="text-[#8A6A1F]" /> Your public profile
          </h2>
          <div className="mt-4 space-y-4">
            <Field label="Display name" value={displayName} maxLength={80}
              onChange={(e) => setDisplayName(e.target.value)} placeholder="Your name" />
            <Field label="Username" value={username} maxLength={24}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. iconic"
              hint="3–24 chars: lowercase letters, numbers, dots, underscores. People send direct letters to this username." />
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-[#2A0D12]">Bio</span>
              <textarea className="field min-h-20" value={bio} maxLength={300}
                onChange={(e) => setBio(e.target.value)}
                placeholder="A line or two about you…" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-[#2A0D12]">Profile visibility</span>
              <select className="field" value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}>
                <option value="public">Public — anyone can find my username</option>
                <option value="private">Private — hidden from search</option>
              </select>
            </label>
            <div className="divide-y divide-burgundy/10">
              <Toggle label="Allow direct letters" hint="People can send letters straight to your inbox."
                checked={allowDirect} onChange={setAllowDirect} />
              <Toggle label="Allow anonymous direct letters" hint="Senders may hide their name. You can still block them."
                checked={allowAnon} onChange={setAllowAnon} disabled={!allowDirect} />
            </div>
            <Button type="button" disabled={busy === 'profile'} onClick={saveProfile} className="w-full py-3">
              {busy === 'profile' ? 'Saving…' : 'Save profile'}
            </Button>
            {profile?.username ? (
              <p className="text-center text-sm text-ink-mute">
                Your public page:{' '}
                <Link href={`/u/${profile.username}`} className="font-medium text-burgundy underline">
                  /u/{profile.username}
                </Link>
              </p>
            ) : null}
          </div>
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-[#2A0D12]">
            <Search size={20} className="text-[#8A6A1F]" /> Find people
          </h2>
          <div className="mt-3 flex gap-2">
            <input className="field" placeholder="Search username or name…" value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void onSearch(); }} />
            <Button type="button" variant="secondary" onClick={onSearch}>Search</Button>
          </div>
          {searchResults.length ? (
            <ul className="mt-3 divide-y divide-burgundy/10">
              {searchResults.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#2A0D12]">{p.display_name || 'Letters user'}</p>
                    <p className="truncate text-sm text-ink-mute">
                      @{p.username || '—'}{p.bio ? ` · ${p.bio}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {p.username ? (
                      <Link href={`/u/${p.username}`} className="chip pressable inline-flex items-center px-3.5 py-1.5 text-xs font-semibold">
                        View
                      </Link>
                    ) : null}
                    {p.username ? (
                      <Link href={`/write?to=${encodeURIComponent(p.username)}`}
                        className="pressable rounded-full bg-[#5A0F1E] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_10px_24px_rgba(90,15,30,0.3)]">
                        Send letter
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-[#2A0D12]">
              <Bell size={20} className="text-[#8A6A1F]" /> Notifications
              {unread ? <span className="rounded-full bg-[#5A0F1E] px-2.5 py-0.5 text-xs font-bold text-white">{unread} new</span> : null}
            </h2>
            {unread ? (
              <Button type="button" variant="ghost" className="text-xs" onClick={() => markRead()}>
                Mark all read
              </Button>
            ) : null}
          </div>
          {notifications.length === 0 ? (
            <p className="mt-3 text-sm text-ink-mute">
              Nothing yet. New direct letters and replies will show up here.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-burgundy/10">
              {notifications.map((n) => (
                <li key={n.id} className={`flex items-start justify-between gap-3 py-3 ${n.read_at ? 'opacity-60' : ''}`}>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#2A0D12]">
                      {String(
                        n.payload?.title || n.payload?.message ||
                        (n.kind === 'letter_opened'
                          ? `Your letter${n.payload?.recipient_name ? ` to ${n.payload.recipient_name}` : ''} was opened`
                          : n.kind === 'letter_reply'
                            ? 'Someone replied to your letter'
                            : n.kind.replaceAll('_', ' ')),
                      )}
                    </p>
                    {n.payload?.body ? <p className="text-sm text-ink-mute">{String(n.payload.body)}</p> : null}
                    <p className="text-xs text-ink-mute">{fmtDateTime(n.created_at)}</p>
                  </div>
                  {!n.read_at ? (
                    <Button type="button" variant="ghost" className="shrink-0 px-2 py-1 text-xs"
                      onClick={() => markRead(n.id)}>
                      Mark read
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 border-t border-burgundy/10 pt-4">
            <h3 className="font-semibold text-[#2A0D12]">Push notifications on this device</h3>
            {pushState === 'unsupported' ? (
              <p className="mt-1 text-sm text-ink-mute">
                This browser does not support web push. On iPhone, add Letters to your Home
                Screen first (Share → Add to Home Screen), then open it from there.
              </p>
            ) : pushState === 'no-vapid' ? (
              <p className="mt-1 text-sm text-ink-mute">
                Push is not configured yet (NEXT_PUBLIC_VAPID_PUBLIC_KEY is not set on the
                server), so subscribing is disabled. In-app notifications above still work.
              </p>
            ) : pushState === 'denied' ? (
              <p className="mt-1 text-sm text-ink-mute">
                Notifications are blocked for this site in your browser settings. Allow them
                there, then come back. On iPhone, add Letters to your Home Screen first.
              </p>
            ) : pushState === 'on' ? (
              <div className="mt-2 flex items-center gap-3">
                <span className="inline-flex items-center gap-1 text-sm font-medium text-[#8A6A1F]">
                  <Bell size={16} /> On for this device
                </span>
                <Button type="button" variant="secondary" disabled={busy === 'push'} onClick={disablePush}>
                  <BellOff size={15} /> Turn off
                </Button>
              </div>
            ) : (
              <div className="mt-2">
                <p className="text-sm text-ink-mute">
                  Get notified the moment a direct letter arrives. On iPhone: Add to Home
                  Screen first, then enable here.
                </p>
                <Button type="button" variant="secondary" className="mt-2"
                  disabled={busy === 'push' || pushState === 'unknown'} onClick={enablePush}>
                  <Bell size={15} /> {busy === 'push' ? 'Enabling…' : 'Enable push'}
                </Button>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-[#2A0D12]">
            <ShieldBan size={20} className="text-[#8A6A1F]" /> Blocked senders
          </h2>
          {blocks.length === 0 ? (
            <p className="mt-2 text-sm text-ink-mute">
              You have not blocked anyone. Block a sender from your{' '}
              <Link href="/inbox" className="underline">inbox</Link> if a letter crosses a line.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-burgundy/10">
              {blocks.map((b) => (
                <li key={b.blocked_id} className="flex items-center justify-between py-3">
                  <span className="font-medium text-[#2A0D12]">{b.label}</span>
                  <Button type="button" variant="secondary" onClick={() => unblock(b.blocked_id)}>
                    Unblock
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-[#2A0D12]">
            <KeyRound size={20} className="text-[#8A6A1F]" /> Change password
          </h2>
          <div className="mt-4 space-y-4">
            <PasswordField label="New password" autoComplete="new-password" value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" />
            <PasswordField label="Confirm new password" autoComplete="new-password" value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Type it again" />
            <Button type="button" variant="secondary" disabled={busy === 'password'} onClick={changePassword}>
              {busy === 'password' ? 'Saving…' : 'Change password'}
            </Button>
          </div>
        </Card>

        <Card>
          <h2 className="font-serif text-xl font-semibold text-[#2A0D12]">Account</h2>
          <Button type="button" variant="secondary" className="mt-4 w-full py-3" onClick={logout}>
            <LogOut size={16} /> Log out
          </Button>
          <div className="mt-6 rounded-[20px] border border-burgundy/25 bg-burgundy-mist/70 p-4 backdrop-blur sm:p-5">
            <h3 className="flex items-center gap-2 font-serif text-lg font-semibold text-[#5A0F1E]">
              <Trash2 size={17} /> Delete account
            </h3>
            <p className="mt-1 text-sm text-ink-soft">
              This permanently removes your profile, letters, photos and inbox. Type DELETE to
              confirm the request.
            </p>
            <div className="mt-3 flex gap-2">
              <input className="field" placeholder="Type DELETE" value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)} />
              <Button type="button" variant="danger" disabled={busy === 'delete'}
                onClick={requestDeleteAccount} className="shrink-0">
                {busy === 'delete' ? 'Requesting…' : 'Request deletion'}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
