// POST /api/push/dispatch — Pages Function port of
// app/api/push/dispatch/route.ts.
//
// Best-effort immediate push dispatch, called by the client right after a
// direct send / direct open so the recipient is notified in seconds instead
// of waiting for cron. Requires a signed-in user; the claim RPC guarantees
// each notification is pushed at most once across dispatch + cron runs.
// The response carries counts only — never recipient or subscription data.
// Without VAPID/SUPABASE_SECRET_KEY configured the fanout reports
// { skipped: true } and nothing is sent.
import { runPushFanout } from '../../_lib/jobs';
import { getUser } from '../../_lib/supabase';
import { json, type PagesContext } from '../../_lib/context';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  let applyCookies: (h: Headers) => Headers = (h) => h;
  try {
    const result = await getUser(env, request);
    applyCookies = result.applyCookies;
    if (!result.user) return json({ error: 'Please log in.' }, 401, applyCookies(new Headers()));
  } catch {
    return json({ error: 'Could not verify your session.' }, 401);
  }
  const push = await runPushFanout(env, 20);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return json({ ok: !(push as any).error, push }, 200, applyCookies(new Headers()));
}
