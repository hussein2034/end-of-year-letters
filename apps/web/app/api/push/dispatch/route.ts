import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { runPushFanout } from '@/lib/server/jobs';

export const dynamic = 'force-dynamic';

/**
 * Best-effort immediate push dispatch, called by the client right after a
 * direct send / direct open so the recipient is notified in seconds instead
 * of waiting for cron. Requires a signed-in user; the claim RPC guarantees
 * each notification is pushed at most once across dispatch + cron runs.
 * The response carries counts only — never recipient or subscription data.
 */
export async function POST() {
  try {
    const sb = await createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Please log in.' }, { status: 401 });
  } catch {
    return NextResponse.json({ error: 'Could not verify your session.' }, { status: 401 });
  }
  const push = await runPushFanout(20);
  return NextResponse.json({ ok: !(push as any).error, push });
}
