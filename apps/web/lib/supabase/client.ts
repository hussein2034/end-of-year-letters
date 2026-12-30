import { createBrowserClient } from '@supabase/ssr';

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

/**
 * Browser Supabase client. Falls back to inert placeholder values when env is
 * missing so pages render (with a setup notice) instead of crashing.
 * Typed as `any`: there is no generated Database type yet, and the revamp
 * schema/RPCs are still landing, so callers validate shapes defensively.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createClient(): any {
  return createBrowserClient(
    SUPABASE_URL || 'https://placeholder.supabase.co',
    SUPABASE_KEY || 'placeholder-publishable-key',
  );
}
