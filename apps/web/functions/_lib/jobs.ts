// Push fanout + photo erasure for Pages Functions — a port of
// lib/server/jobs.ts with env passed in (context.env) instead of
// process.env. The pure cores are shared with the Next/Workers routes so
// behaviour cannot drift: push-core.mjs (WebCrypto VAPID/aes128gcm) and
// env-core.mjs (env inspection, cron auth, deletion selection).
import { inspectEnv, pendingPhotoDeletions } from '../../lib/server/env-core.mjs';
import { sendWebPush, pushPayloadForNotification } from '../../lib/server/push-core.mjs';
import { supabaseAdmin } from './supabase';
import type { Env } from './context';

export function envStatus(env: Env) {
  return inspectEnv(env as Record<string, string | undefined>);
}

/**
 * Push fanout: claim unpushed notifications (migration 004 RPC, service-role
 * only, SKIP LOCKED so overlapping runs cannot double-send), send to every
 * subscription of the recipient, prune dead subscriptions (404/410), then
 * mark the notification sent. A notification with no subscriptions is marked
 * sent (in-app notification remains the record). Failures keep push_sent_at
 * null and are retried by a later run until push_attempts reaches 5.
 */
export async function runPushFanout(env: Env, limit = 50) {
  const status = envStatus(env);
  if (!status.features.pushSend) {
    return { skipped: true, reason: 'push not configured (VAPID keys/subject + SUPABASE_SECRET_KEY required)', claimed: 0, sent: 0, failed: 0, pruned: 0 };
  }
  const admin = supabaseAdmin(env);
  if (!admin) {
    return { skipped: true, reason: 'push not configured (VAPID keys/subject + SUPABASE_SECRET_KEY required)', claimed: 0, sent: 0, failed: 0, pruned: 0 };
  }
  const { data: claimed, error } = await admin.rpc('claim_notifications_for_push', { p_limit: limit });
  if (error) return { skipped: false, error: error.message, claimed: 0, sent: 0, failed: 0, pruned: 0 };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const notifications: any[] = Array.isArray(claimed) ? claimed : [];
  let sent = 0; let failed = 0; let pruned = 0;
  const vapid = {
    publicKey: env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string,
    privateKey: env.VAPID_PRIVATE_KEY as string,
    subject: env.VAPID_SUBJECT as string,
  };
  for (const n of notifications) {
    const { data: subs } = await admin
      .from('push_subscriptions').select('id,endpoint,keys').eq('user_id', n.user_id);
    const payload = pushPayloadForNotification(n);
    let delivered = 0; let lastError: string | null = null;
    for (const sub of subs || []) {
      try {
        const res = await sendWebPush(sub, payload, vapid);
        if (res.ok) delivered++;
        else if (res.gone) {
          await admin.from('push_subscriptions').delete().eq('id', sub.id);
          pruned++;
        } else lastError = `push service ${res.status}`;
      } catch (e) {
        lastError = e instanceof Error ? e.message : 'push send failed';
      }
    }
    const noSubs = !subs || subs.length === 0;
    if (delivered > 0 || noSubs) {
      await admin.from('notifications')
        .update({ push_sent_at: new Date().toISOString(), push_last_error: null })
        .eq('id', n.id);
      sent++;
    } else {
      await admin.from('notifications')
        .update({ push_last_error: lastError, push_claimed_at: null })
        .eq('id', n.id);
      failed++;
    }
  }
  return { skipped: false, claimed: notifications.length, sent, failed, pruned };
}

/**
 * Photo erasure: mark photos erased 24h after first open (RPC from
 * migration 002), then delete the actual storage objects and stamp
 * storage_deleted_at (migration 004). Deletion is retried on every run for
 * any erased row not yet stamped, so a storage failure cannot strand an
 * object forever. Letter text is never touched.
 */
export async function runPhotoErasure(env: Env, limit = 200) {
  const admin = supabaseAdmin(env);
  if (!admin) return { skipped: true, reason: 'SUPABASE_SECRET_KEY not configured', erased: 0, deleted: 0, failed: 0 };
  const { data: newlyErased, error } = await admin.rpc('erase_expired_letter_photos');
  if (error) return { skipped: false, error: error.message, erased: 0, deleted: 0, failed: 0 };
  const { data: rows, error: listErr } = await admin
    .from('letter_photos')
    .select('id,storage_path,erased_at,storage_deleted_at')
    .not('erased_at', 'is', null)
    .is('storage_deleted_at', null)
    .not('storage_path', 'is', null)
    .limit(limit);
  if (listErr) return { skipped: false, error: listErr.message, erased: newlyErased?.length || 0, deleted: 0, failed: 0 };
  const pending = pendingPhotoDeletions(rows || [], limit);
  let deleted = 0; let failed = 0;
  // Batch object removal, then stamp only the rows in successful batches.
  const batchSize = 50;
  for (let i = 0; i < pending.length; i += batchSize) {
    const batch = pending.slice(i, i + batchSize);
    const { error: rmErr } = await admin.storage
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .from('letter-photos').remove(batch.map((r: any) => r.storage_path));
    if (rmErr) { failed += batch.length; continue; }
    const { error: stampErr } = await admin.from('letter_photos')
      .update({ storage_deleted_at: new Date().toISOString() })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .in('id', batch.map((r: any) => r.id));
    if (stampErr) failed += batch.length; else deleted += batch.length;
  }
  return { skipped: false, erased: newlyErased?.length || 0, deleted, failed };
}
