import { redirect } from 'next/navigation';
import { createClient, supabaseEnv, type AdminSupabaseClient } from './supabase/server';

export type AdminContext =
  | { status: 'ok'; supabase: AdminSupabaseClient; userId: string; email: string | null }
  | { status: 'unauthenticated' }
  | { status: 'denied'; email: string | null }
  | { status: 'setup'; message: string };

/** True when a PostgREST/Postgres error means the revamp schema is not applied yet. */
export function isSchemaMissing(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  // 42P01 undefined_table, 42883 undefined_function, PGRST200/202/204/205 schema-cache misses
  if (error.code && ['42P01', '42883', 'PGRST200', 'PGRST202', 'PGRST204', 'PGRST205'].includes(error.code)) return true;
  const m = (error.message ?? '').toLowerCase();
  return m.includes('does not exist') || m.includes('could not find the table') || m.includes('schema cache');
}

export const SETUP_MESSAGE =
  'The revamp schema does not appear to be applied to the Supabase project yet ' +
  '(expected tables such as profiles, user_roles and letters). Apply ' +
  'supabase/migrations/202612300001_revamp_schema.sql and ' +
  '202612300002_rpc_security_storage.sql to project rzoykwptulywqejitjku, ' +
  'then grant the admin role: insert into public.user_roles(user_id, role) ' +
  "values ('<auth-user-uuid>', 'admin');";

/**
 * Server-side admin guard. Every admin page and route handler must call this
 * (or requireAdminPage) — access is decided by auth.getUser() plus a
 * user_roles row with role='admin', never by hiding UI in the browser.
 */
export async function getAdminContext(): Promise<AdminContext> {
  if (!supabaseEnv()) {
    return {
      status: 'setup',
      message:
        'NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are not set for the admin app. ' +
        'Copy apps/admin/.env.example to .env.local (local) or set them in Cloudflare.',
    };
  }
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) return { status: 'unauthenticated' };

  const { data, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .eq('role', 'admin')
    .maybeSingle();

  if (error) {
    if (isSchemaMissing(error)) return { status: 'setup', message: SETUP_MESSAGE };
    return { status: 'setup', message: `Could not verify the admin role (${error.message}). ${SETUP_MESSAGE}` };
  }
  if (!data) return { status: 'denied', email: user.email ?? null };
  return { status: 'ok', supabase, userId: user.id, email: user.email ?? null };
}

/** Page variant: redirects to /login when signed out, /denied when not an admin.
 *  Returns the context (ok or setup) so pages can render a setup notice. */
export async function requireAdminPage(nextPath: string): Promise<Extract<AdminContext, { status: 'ok' | 'setup' }>> {
  const ctx = await getAdminContext();
  if (ctx.status === 'unauthenticated') redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (ctx.status === 'denied') redirect('/denied');
  return ctx;
}
