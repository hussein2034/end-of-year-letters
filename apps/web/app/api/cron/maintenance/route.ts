import { NextResponse, type NextRequest } from 'next/server';
import { isAuthorizedCron } from '@/lib/server/env-core.mjs';
import { runPhotoErasure, runPushFanout } from '@/lib/server/jobs';

export const dynamic = 'force-dynamic';

/**
 * Scheduled maintenance: photo erasure + push fanout.
 * Call every 5–15 minutes from an external scheduler (see
 * docs/PREVIEW_READINESS.md) with header: Authorization: Bearer <CRON_SECRET>.
 * Without CRON_SECRET configured the endpoint refuses everything.
 */
export async function POST(req: NextRequest) {
  if (!isAuthorizedCron(req.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const [photos, push] = await Promise.all([runPhotoErasure(), runPushFanout()]);
  const ok = !(photos as any).error && !(push as any).error;
  return NextResponse.json({ ok, photos, push }, { status: ok ? 200 : 500 });
}
