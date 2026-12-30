// Shared types/helpers for Cloudflare Pages Functions (apps/web/functions/).
// These mirror the Next.js routes under app/api + app/auth for the static
// Pages export; the Workers/OpenNext routes stay intact and unchanged.
// All configuration comes from context.env (Pages vars/secrets) — nothing
// secret is hardcoded here, and every feature degrades honestly when its
// secret is missing, exactly like the Next routes.

/** Pages environment bindings. Names only — values live in Cloudflare. */
export interface Env {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  NEXT_PUBLIC_VAPID_PUBLIC_KEY?: string;
  SUPABASE_SECRET_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  CRON_SECRET?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

/** Minimal Pages Functions context (avoids a @cloudflare/workers-types dep). */
export interface PagesContext {
  request: Request;
  env: Env;
  params: Record<string, string | string[]>;
  waitUntil: (promise: Promise<unknown>) => void;
  next: () => Promise<Response>;
}

export function json(body: unknown, status = 200, headers: Headers = new Headers()): Response {
  headers.set('content-type', 'application/json');
  return new Response(JSON.stringify(body), { status, headers });
}

/** Mirrors safeNext in lib/helpers.ts (kept local: helpers touches process.env). */
export function safeNext(next: string | null | undefined, fallback = '/letters'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return fallback;
  return next;
}
