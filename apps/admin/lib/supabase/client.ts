import { createBrowserClient } from '@supabase/ssr';

/**
 * Browser Supabase client for the admin app (Cloudflare Pages static export
 * has no server). Uses ONLY the publishable key: every query runs as the
 * signed-in user and is bound by Row Level Security (`is_admin()` policies
 * and the security_invoker admin views in supabase/migrations 001-002).
 * A non-admin therefore sees at most their own rows, whatever this UI does.
 * Never add a secret/service key here — it would ship to every browser.
 */
export function supabaseEnv(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

let cached: ReturnType<typeof createBrowserClient> | null = null;

export function createClient() {
  if (cached) return cached;
  const env = supabaseEnv();
  if (!env) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  cached = createBrowserClient(env.url, env.key);
  return cached;
}

export type AdminSupabaseClient = ReturnType<typeof createClient>;
