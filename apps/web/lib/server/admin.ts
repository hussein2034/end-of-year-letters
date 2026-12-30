import { createClient } from '@supabase/supabase-js';
import { inspectEnv } from '@/lib/server/env-core.mjs';

/** Secret-key Supabase client, or null when not configured. Server only. */
export function supabaseAdmin(): any | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return null;
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function envStatus() {
  return inspectEnv(process.env as Record<string, string | undefined>);
}
