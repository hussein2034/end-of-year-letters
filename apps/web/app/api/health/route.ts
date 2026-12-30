import { NextResponse } from 'next/server';
import { envStatus } from '@/lib/server/admin';

export const dynamic = 'force-dynamic';

/** Preview readiness probe: feature booleans only, never env values. */
export async function GET() {
  const status = envStatus();
  return NextResponse.json({
    ok: status.missingRequired.length === 0 && status.problems.length === 0,
    features: status.features,
    missingRequired: status.missingRequired,
    problems: status.problems,
  });
}
