import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';

export function supabaseEnv(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

/** Server client bound to request cookies. Throws only if env is missing;
 *  callers that must degrade gracefully check supabaseEnv() first (lib/auth.ts).
 *  Kept for the Workers/OpenNext server build; the Cloudflare Pages static
 *  export uses lib/supabase/client.ts (browser client, publishable key,
 *  RLS-bound) and does not import this module. */
export async function createClient() {
  const env = supabaseEnv();
  if (!env) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  const cookieStore = await cookies();
  return createServerClient(env.url, env.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet: { name: string; value: string; options: CookieOptions }[]) => {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Component render: middleware is responsible for session refresh.
        }
      },
    },
  });
}

export type AdminSupabaseClient = Awaited<ReturnType<typeof createClient>>;
