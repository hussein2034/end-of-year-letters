'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient, supabaseEnv, type AdminSupabaseClient } from './supabase/client';
import { SAMPLE_ADMIN_EMAIL, SAMPLE_ADMIN_ID, createSampleClient, isPreviewSampleMode } from './sample-data';

/**
 * Client-side admin guard for the static (Cloudflare Pages) admin app.
 *
 * Every admin page calls useAdminGuard(): it checks auth.getUser() plus a
 * user_roles row with role='admin', redirecting signed-out visitors to
 * /login and signed-in non-admins to /denied before any data query runs.
 *
 * This redirect is UX, not the security boundary. The boundary is Postgres
 * RLS: the browser client only holds the publishable key, admin views are
 * security_invoker, and policies key off is_admin() — so a non-admin who
 * bypasses this UI still sees at most their own rows and cannot mutate
 * reports (admin_all_reports) or export other accounts.
 */
export type AdminContext =
  | { status: 'loading' }
  | { status: 'ok'; supabase: AdminSupabaseClient; userId: string; email: string | null; sample?: boolean }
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

/** One-shot admin check (no redirect). Used by the page guard and re-run
 *  immediately before mutations/exports (report actions, CSV export). */
export async function checkAdmin(): Promise<Exclude<AdminContext, { status: 'loading' }>> {
  // Preview/sample mode (Hussein, 2026-12-30): revamp preview hostnames show
  // invented sample data only — no actual user data, no Supabase queries.
  // Production hostnames never match isPreviewSampleMode's hostname rule.
  if (isPreviewSampleMode()) {
    return {
      status: 'ok',
      supabase: createSampleClient() as unknown as AdminSupabaseClient,
      userId: SAMPLE_ADMIN_ID,
      email: SAMPLE_ADMIN_EMAIL,
      sample: true,
    };
  }
  if (!supabaseEnv()) {
    return {
      status: 'setup',
      message:
        'NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are not set for the admin app. ' +
        'Copy apps/admin/.env.example to .env.local (local) or set them in Cloudflare Pages.',
    };
  }
  const supabase = createClient();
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

/** Alias kept for the reports action (app/reports/actions.ts), which
 *  imported getAdminContext from the pre-Pages server version of this
 *  module. Same one-shot check as checkAdmin(). */
export const getAdminContext = checkAdmin;

/**
 * Page guard hook. Returns 'loading' until the check resolves (pages render
 * their skeleton and run NO data queries meanwhile), then 'ok' or 'setup'.
 * Unauthenticated -> /login?next=<nextPath>; non-admin -> /denied.
 */
export function useAdminGuard(nextPath: string): Extract<AdminContext, { status: 'loading' | 'ok' | 'setup' }> {
  const router = useRouter();
  const [ctx, setCtx] = useState<Extract<AdminContext, { status: 'loading' | 'ok' | 'setup' }>>({
    status: 'loading',
  });

  useEffect(() => {
    let cancelled = false;
    checkAdmin()
      .then((result) => {
        if (cancelled) return;
        if (result.status === 'unauthenticated') {
          router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
        } else if (result.status === 'denied') {
          router.replace('/denied');
        } else {
          setCtx(result);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setCtx({
            status: 'setup',
            message: err instanceof Error ? err.message : 'Could not verify the admin role.',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [nextPath, router]);

  return ctx;
}
