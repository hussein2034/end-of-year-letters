// Supabase clients for Pages Functions, equivalent to lib/supabase/server.ts
// (cookie-based @supabase/ssr client) and lib/server/admin.ts (secret key),
// but reading env from context.env and cookies from the raw Request.
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import type { Env } from './context';

interface CookieToSet {
  name: string;
  value: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  options?: any;
}

function parseCookies(header: string | null): { name: string; value: string }[] {
  if (!header) return [];
  const out: { name: string; value: string }[] = [];
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    let value = part.slice(eq + 1).trim();
    try { value = decodeURIComponent(value); } catch { /* keep raw value */ }
    if (name) out.push({ name, value });
  }
  return out;
}

function serializeCookie({ name, value, options = {} }: CookieToSet): string {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path || '/'}`);
  if (options.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(options.maxAge)}`);
  if (options.expires) {
    const d = options.expires instanceof Date ? options.expires : new Date(options.expires);
    if (!Number.isNaN(d.getTime())) parts.push(`Expires=${d.toUTCString()}`);
  }
  if (options.domain) parts.push(`Domain=${options.domain}`);
  if (options.sameSite) {
    const s = String(options.sameSite);
    parts.push(`SameSite=${s.charAt(0).toUpperCase()}${s.slice(1).toLowerCase()}`);
  }
  if (options.secure) parts.push('Secure');
  if (options.httpOnly) parts.push('HttpOnly');
  return parts.join('; ');
}

/**
 * Cookie-based Supabase client for this request. Any cookies Supabase wants
 * to set (session refresh, code exchange) are collected; call
 * `applyCookies(headers)` on the response you return so they reach the
 * browser — the Pages equivalent of Next's cookies().set.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function supabaseFromRequest(env: Env, request: Request): { client: any; applyCookies: (h: Headers) => Headers } {
  const pending: CookieToSet[] = [];
  const client = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'placeholder-publishable-key',
    {
      cookies: {
        getAll: () => parseCookies(request.headers.get('cookie')),
        setAll: (xs: CookieToSet[]) => { pending.push(...xs); },
      },
    },
  );
  const applyCookies = (headers: Headers): Headers => {
    for (const c of pending) headers.append('set-cookie', serializeCookie(c));
    return headers;
  };
  return { client, applyCookies };
}

/** Signed-in user for this request, or null (throws only on hard failure). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getUser(env: Env, request: Request): Promise<{ user: any | null; applyCookies: (h: Headers) => Headers }> {
  const { client, applyCookies } = supabaseFromRequest(env, request);
  const { data: { user } } = await client.auth.getUser();
  return { user, applyCookies };
}

/** Secret-key Supabase client, or null when not configured. Server only. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function supabaseAdmin(env: Env): any | null {
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return null;
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
