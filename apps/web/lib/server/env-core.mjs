// Pure env validation shared by server routes and node tests.
// Values are never echoed back — only names and booleans.

import { validateVapidKeys } from './push-core.mjs';

export const SERVER_ENV = [
  { name: 'NEXT_PUBLIC_SUPABASE_URL', required: true, secret: false },
  { name: 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', required: true, secret: false },
  { name: 'NEXT_PUBLIC_VAPID_PUBLIC_KEY', required: false, secret: false, feature: 'push subscribe UI' },
  { name: 'SUPABASE_SECRET_KEY', required: false, secret: true, feature: 'photo signing, push fanout, photo erasure' },
  { name: 'VAPID_PRIVATE_KEY', required: false, secret: true, feature: 'push sending' },
  { name: 'VAPID_SUBJECT', required: false, secret: false, feature: 'push sending (mailto: or https: contact)' },
  { name: 'CRON_SECRET', required: false, secret: true, feature: 'cron maintenance endpoint' },
  { name: 'GEMINI_API_KEY', required: false, secret: true, feature: 'AI drafting (template fallback without it)' },
  { name: 'GEMINI_MODEL', required: false, secret: false, feature: 'AI model override' },
];

const PLACEHOLDER = /^(|placeholder|changeme|your[-_].*|xxx+)$/i;

export function inspectEnv(env = {}) {
  const present = {};
  const missingRequired = [];
  for (const spec of SERVER_ENV) {
    const v = typeof env[spec.name] === 'string' ? env[spec.name].trim() : '';
    present[spec.name] = Boolean(v) && !PLACEHOLDER.test(v);
    if (spec.required && !present[spec.name]) missingRequired.push(spec.name);
  }
  const problems = [];
  if (present.NEXT_PUBLIC_SUPABASE_URL) {
    try {
      const u = new URL(env.NEXT_PUBLIC_SUPABASE_URL);
      if (u.protocol !== 'https:' || !u.hostname.endsWith('.supabase.co')) {
        problems.push('NEXT_PUBLIC_SUPABASE_URL should be https://<ref>.supabase.co');
      }
    } catch { problems.push('NEXT_PUBLIC_SUPABASE_URL is not a valid URL'); }
  }
  if (present.VAPID_SUBJECT && !/^(mailto:|https:\/\/)/.test(env.VAPID_SUBJECT.trim())) {
    problems.push('VAPID_SUBJECT must start with mailto: or https://');
  }
  if (present.GEMINI_MODEL && !/^[a-z0-9][a-z0-9._-]{1,80}$/i.test(env.GEMINI_MODEL.trim())) {
    problems.push('GEMINI_MODEL looks malformed');
  }
  const pushConfigured = present.NEXT_PUBLIC_VAPID_PUBLIC_KEY && present.VAPID_PRIVATE_KEY && present.VAPID_SUBJECT;
  if (present.NEXT_PUBLIC_VAPID_PUBLIC_KEY || present.VAPID_PRIVATE_KEY) {
    problems.push(...validateVapidKeys(env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY));
  }
  return {
    present,
    missingRequired,
    problems,
    features: {
      supabase: present.NEXT_PUBLIC_SUPABASE_URL && present.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      pushSubscribe: present.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
      pushSend: pushConfigured && present.SUPABASE_SECRET_KEY && problems.length === 0,
      photoSigning: present.SUPABASE_SECRET_KEY,
      photoErasure: present.SUPABASE_SECRET_KEY && present.CRON_SECRET,
      cron: present.CRON_SECRET,
      aiDraft: present.GEMINI_API_KEY,
    },
  };
}

/** Constant-time-ish bearer check for the cron endpoint. */
export function isAuthorizedCron(authHeader, cronSecret) {
  if (!cronSecret || typeof authHeader !== 'string') return false;
  const expected = `Bearer ${cronSecret}`;
  if (authHeader.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= authHeader.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

/** Which erased-photo rows still need their storage object deleted. */
export function pendingPhotoDeletions(rows, limit = 200) {
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => r && r.storage_path && r.erased_at && !r.storage_deleted_at)
    .slice(0, Math.max(1, limit));
}
