// POST /api/cron/maintenance — Pages Function port of
// app/api/cron/maintenance/route.ts.
//
// Scheduled maintenance: photo erasure + push fanout. Call every 5–15
// minutes with header: Authorization: Bearer <CRON_SECRET>. Without
// CRON_SECRET configured the endpoint refuses everything.
//
// GAP: Cloudflare Pages Functions have no scheduled (cron) trigger — that
// is a Workers feature. This endpoint must be called by an external
// scheduler: a small dedicated Worker with a Cron Trigger that fetches
// this URL with the bearer header, Supabase pg_cron + pg_net (secret in
// Vault), or an uptime pinger that supports custom headers. See
// docs/CLOUDFLARE_PAGES.md ("Cron on Pages").
import { isAuthorizedCron } from '../../../lib/server/env-core.mjs';
import { runPhotoErasure, runPushFanout } from '../../_lib/jobs';
import { json, type PagesContext } from '../../_lib/context';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isAuthorizedCron(request.headers.get('authorization'), env.CRON_SECRET)) {
    return json({ error: 'Unauthorized' }, 401);
  }
  const [photos, push] = await Promise.all([runPhotoErasure(env), runPushFanout(env)]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ok = !(photos as any).error && !(push as any).error;
  return json({ ok, photos, push }, ok ? 200 : 500);
}
