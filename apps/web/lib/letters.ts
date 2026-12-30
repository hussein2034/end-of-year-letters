import { generateToken, sha256Hex, letterUrl, monthKey, isSetupError } from './helpers';
import type { Letter, OpeningStyle, Profile } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Current auth user or null (never throws). */
export async function getUser(sb: any): Promise<any | null> {
  try {
    const { data } = await sb.auth.getUser();
    return data?.user ?? null;
  } catch {
    return null;
  }
}

/**
 * Fetch the caller's profile row, creating it if the handle_new_user trigger
 * has not run / does not exist yet. Returns { profile, setupPending, error }.
 */
export async function ensureProfile(
  sb: any,
  user: any,
): Promise<{ profile: Profile | null; setupPending: boolean; error: any }> {
  const { data, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (data) return { profile: data as Profile, setupPending: false, error: null };
  if (error && isSetupError(error)) return { profile: null, setupPending: true, error };
  const displayName =
    user.user_metadata?.display_name || user.user_metadata?.full_name || null;
  const { data: inserted, error: insErr } = await sb
    .from('profiles')
    .insert({ id: user.id, email: user.email, display_name: displayName })
    .select('*')
    .single();
  if (inserted) return { profile: inserted as Profile, setupPending: false, error: null };
  // Race with trigger: re-read once.
  const { data: again } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (again) return { profile: again as Profile, setupPending: false, error: null };
  return { profile: null, setupPending: isSetupError(insErr), error: insErr };
}

export interface SaveLetterInput {
  id?: string;
  ownerId: string;
  recipientName: string;
  message: string;
  openingStyle: OpeningStyle;
  status?: 'draft' | 'published';
  isBusiness?: boolean;
  templateKey?: string | null;
}

export async function saveLetter(sb: any, input: SaveLetterInput): Promise<Letter> {
  const row: Record<string, unknown> = {
    owner_id: input.ownerId,
    recipient_name: input.recipientName.trim(),
    message: input.message,
    opening_style: input.openingStyle,
  };
  if (input.status) row.status = input.status;
  if (input.isBusiness !== undefined) row.is_business = input.isBusiness;
  if (input.templateKey !== undefined) row.template_key = input.templateKey;

  const query = input.id
    ? sb.from('letters').update(row).eq('id', input.id).eq('owner_id', input.ownerId)
    : sb.from('letters').insert(row);
  const { data, error } = await query.select('*').single();
  if (error) throw error;
  return data as Letter;
}

/**
 * Mint a share link: random token shown once, only its SHA-256 hash stored
 * in letter_links (matching the legacy token_hash preservation design).
 */
export async function createLetterLink(
  sb: any,
  letterId: string,
  expiryDays: number | null,
): Promise<{ token: string; url: string; expiresAt: string | null }> {
  const token = generateToken();
  const tokenHash = await sha256Hex(token);
  const expiresAt = expiryDays
    ? new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000).toISOString()
    : null;
  const { error } = await sb.from('letter_links').insert({
    letter_id: letterId,
    token_hash: tokenHash,
    expires_at: expiresAt,
  });
  if (error) throw error;
  return { token, url: letterUrl(token), expiresAt };
}

export interface PhotoDraft {
  key: string;
  file?: File;
  previewUrl?: string;
  caption: string;
  note: string;
  existingId?: string;
  storagePath?: string | null;
  removed?: boolean;
}

function safeFileName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').slice(-60) || 'photo.jpg';
}

/**
 * Sync photo drafts to storage bucket `letter-photos` (private) + letter_photos.
 * Returns a list of non-fatal warnings (e.g. bucket not created yet) so the
 * letter itself still saves.
 */
export async function syncPhotos(
  sb: any,
  userId: string,
  letterId: string,
  photos: PhotoDraft[],
): Promise<string[]> {
  const warnings: string[] = [];
  const active = photos.filter((p) => !p.removed);
  const removed = photos.filter((p) => p.removed && p.existingId);

  for (const p of removed) {
    if (p.storagePath) {
      await sb.storage.from('letter-photos').remove([p.storagePath]).catch(() => undefined);
    }
    const { error } = await sb.from('letter_photos').delete().eq('id', p.existingId);
    if (error) warnings.push(`Could not remove a photo: ${error.message}`);
  }

  for (let i = 0; i < active.length; i++) {
    const p = active[i];
    if (p.existingId) {
      const { error } = await sb
        .from('letter_photos')
        .update({ caption: p.caption, note: p.note, sort_order: i })
        .eq('id', p.existingId);
      if (error) warnings.push(`Could not update a photo caption: ${error.message}`);
      continue;
    }
    if (!p.file) continue;
    const path = `${userId}/${letterId}/${generateToken(12)}-${safeFileName(p.file.name)}`;
    const { error: upErr } = await sb.storage
      .from('letter-photos')
      .upload(path, p.file, { contentType: p.file.type || 'image/jpeg', upsert: false });
    if (upErr) {
      warnings.push(`Photo upload failed (${p.file.name}): ${upErr.message}`);
      continue;
    }
    const { error: rowErr } = await sb.from('letter_photos').insert({
      letter_id: letterId,
      storage_path: path,
      mime: p.file.type || null,
      size_bytes: p.file.size,
      caption: p.caption,
      note: p.note,
      sort_order: i,
    });
    if (rowErr) warnings.push(`Photo saved to storage but not linked: ${rowErr.message}`);
  }
  return warnings;
}

/** Signed URL for a private photo (owner view). Null when unavailable. */
export async function signedPhotoUrl(sb: any, storagePath: string | null): Promise<string | null> {
  if (!storagePath) return null;
  try {
    const { data, error } = await sb.storage
      .from('letter-photos')
      .createSignedUrl(storagePath, 60 * 60);
    if (error) return null;
    return data?.signedUrl ?? null;
  } catch {
    return null;
  }
}

/**
 * Search public profiles. Prefers search_profiles(p_q) RPC from the pending
 * migration; falls back to a direct profiles query (public visibility RLS).
 */
export async function searchProfiles(sb: any, q: string): Promise<Profile[]> {
  const query = q.trim().replace(/^@/, '');
  if (!query) return [];
  const { data, error } = await sb.rpc('search_profiles', { p_q: query });
  if (!error && Array.isArray(data)) {
    // RPC returns minimal columns; enrich with direct-letter flags from the
    // public_profiles view so senders can respect opt-outs before sending.
    const rows = data as Profile[];
    if (rows.length) {
      const { data: flags } = await sb
        .from('public_profiles')
        .select('id,allow_direct_letters,allow_anonymous_direct,direct_from')
        .in('id', rows.map((r) => r.id));
      const byId = new Map((flags || []).map((f: any) => [f.id, f]));
      rows.forEach((r) => Object.assign(r, byId.get(r.id) || {}));
    }
    return rows;
  }
  const like = `%${query.replace(/[%_]/g, '')}%`;
  const { data: rows, error: err2 } = await sb
    .from('profiles')
    .select('id,email,display_name,username,bio,visibility,allow_direct_letters,allow_anonymous_direct,direct_from')
    .or(`username.ilike.${like},display_name.ilike.${like}`)
    .limit(10);
  if (err2) throw err2;
  return (rows || []) as Profile[];
}

export async function findProfileByUsername(sb: any, username: string): Promise<Profile | null> {
  const clean = username.trim().replace(/^@/, '').toLowerCase();
  // public_profiles view: safe columns, readable by anon (profiles table is not).
  const { data, error } = await sb
    .from('public_profiles')
    .select('*')
    .eq('username', clean)
    .maybeSingle();
  if (!error) return (data as Profile) ?? null;
  if (!isSetupError(error)) throw error;
  const fallback = await sb.from('profiles').select('*').eq('username', clean).maybeSingle();
  if (fallback.error) throw fallback.error;
  return (fallback.data as Profile) ?? null;
}

/** Insert a direct delivery. Notification/push fan-out is server-side (RLS
 *  prevents inserting notifications for another user from the client). */
export async function sendDirect(
  sb: any,
  letterId: string,
  recipientId: string,
  anonymous: boolean,
): Promise<void> {
  // Server-enforced (allow-direct/anonymous/blocks + notification) via RPC.
  const { data, error } = await sb.rpc('send_direct', {
    p_letter_id: letterId, p_recipient_id: recipientId, p_anonymous: anonymous,
  });
  if (!error && data?.ok) {
    // Best-effort immediate push; cron fanout is the backstop.
    fetch('/api/push/dispatch', { method: 'POST' }).catch(() => undefined);
    return;
  }
  if (!error && data && !data.ok) throw new Error(data.error || 'Direct send not allowed');
  if (error && !isSetupError(error)) throw error;
  const fallback = await sb.from('direct_deliveries').insert({
    letter_id: letterId, recipient_id: recipientId, anonymous, state: 'pending',
  });
  if (fallback.error) throw fallback.error;
}

export async function getBusinessUsage(
  sb: any,
  userId: string,
): Promise<{ sends: number; month: string; remaining: number | null; error: any }> {
  const { data, error } = await sb.rpc('business_quota_status', {});
  if (!error && data?.ok) {
    return { sends: data.used ?? 0, month: data.month || monthKey(), remaining: data.remaining ?? null, error: null };
  }
  // Fallback (RPC not applied yet): own-row read of business_usage.
  const month = monthKey();
  const { data: row, error: err2 } = await sb
    .from('business_usage').select('*').eq('user_id', userId).eq('month', month).maybeSingle();
  if (err2) return { sends: 0, month, remaining: null, error: err2 };
  return { sends: row?.sends ?? 0, month, remaining: null, error: null };
}

/**
 * Atomically consume one business send via consume_business_send RPC
 * (10/month, enforced server-side). Returns { ok, error, used, remaining }.
 * If the RPC is not applied yet, ok=false with setupPending=true so callers
 * can decide to proceed with an honest warning instead of blocking sends.
 */
export async function consumeBusinessSend(
  sb: any,
): Promise<{ ok: boolean; quotaExceeded: boolean; setupPending: boolean; used: number | null; remaining: number | null; error: any }> {
  const { data, error } = await sb.rpc('consume_business_send', { p_count: 1 });
  if (error) {
    return { ok: false, quotaExceeded: false, setupPending: isSetupError(error), used: null, remaining: null, error };
  }
  if (data?.ok) {
    return { ok: true, quotaExceeded: false, setupPending: false, used: data.used ?? null, remaining: data.remaining ?? null, error: null };
  }
  return {
    ok: false,
    quotaExceeded: data?.error === 'quota_exceeded',
    setupPending: false,
    used: data?.used ?? null,
    remaining: data?.remaining ?? null,
    error: data,
  };
}

/** Aggregate visit ping; silently ignored until record_visit RPC exists. */
export async function recordVisit(sb: any): Promise<void> {
  try {
    if (typeof window !== 'undefined') {
      if (sessionStorage.getItem('letters-visit-recorded')) return;
      sessionStorage.setItem('letters-visit-recorded', '1');
    }
    await sb.rpc('record_visit', { p_country: null, p_region: null, p_city: null });
  } catch {
    /* analytics must never break the page */
  }
}
