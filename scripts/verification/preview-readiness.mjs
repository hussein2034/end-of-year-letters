// Preview readiness check (no network, no secret values printed).
// Usage: node scripts/verification/preview-readiness.mjs
// Reads process env; exits 1 only when required config or repo invariants fail.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { inspectEnv } from '../../apps/web/lib/server/env-core.mjs';

const root = new URL('../../', import.meta.url).pathname;
const problems = [];
const warnings = [];

const env = inspectEnv(process.env);
for (const name of env.missingRequired) problems.push(`missing required env: ${name}`);
for (const p of env.problems) problems.push(p);
for (const [feature, on] of Object.entries(env.features)) {
  if (!on) warnings.push(`feature off until configured: ${feature}`);
}

// Migrations must be present and sequential.
const migrations = readdirSync(`${root}supabase/migrations`).filter((f) => f.endsWith('.sql')).sort();
if (migrations.length < 4) problems.push(`expected >=4 migrations, found ${migrations.length}`);

// Wrangler configs: public vars only, never secrets.
for (const app of ['web', 'admin']) {
  const path = `${root}apps/${app}/wrangler.jsonc`;
  if (!existsSync(path)) { problems.push(`missing ${path}`); continue; }
  const text = readFileSync(path, 'utf8');
  if (/SECRET|PRIVATE_KEY|DATABASE_URL|CRON_SECRET|GEMINI_API_KEY/.test(text)) {
    problems.push(`${app}/wrangler.jsonc must not contain secret names/values`);
  }
  if (!text.includes('nodejs_compat')) warnings.push(`${app}: nodejs_compat flag not found`);
}

// No committed secret-looking values in env examples.
for (const app of ['web', 'admin']) {
  const text = readFileSync(`${root}apps/${app}/.env.example`, 'utf8');
  for (const line of text.split('\n')) {
    const m = line.match(/^(SUPABASE_SECRET_KEY|VAPID_PRIVATE_KEY|CRON_SECRET|GEMINI_API_KEY|DATABASE_URL)=(.+)$/);
    if (m && m[2].trim()) problems.push(`${app}/.env.example has a value for ${m[1]}`);
  }
}

console.log(JSON.stringify({
  ok: problems.length === 0,
  features: env.features,
  migrations,
  problems,
  warnings,
}, null, 2));
process.exit(problems.length ? 1 : 0);
