// GET /api/health — Pages Function equivalent of app/api/health/route.ts.
// Preview readiness probe: feature booleans only, never env values.
import { envStatus } from '../_lib/jobs';
import { json, type PagesContext } from '../_lib/context';

export function onRequestGet(context: PagesContext): Response {
  const status = envStatus(context.env);
  return json({
    ok: status.missingRequired.length === 0 && status.problems.length === 0,
    target: 'cloudflare-pages',
    features: status.features,
    missingRequired: status.missingRequired,
    problems: status.problems,
  });
}
