import { getAdminContext } from '@/lib/auth';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Resolve/dismiss a report. Re-verifies the admin role on every call;
 *  RLS (admin_all_reports) is the second line of defence. Migration
 *  202612300002 also stamps resolved_at/resolved_by and writes an audit row.
 *
 *  This was a Next server action ('use server' + revalidatePath) in the
 *  Workers build. The Cloudflare Pages admin is a static export with no
 *  server, so the same update now runs in the browser as the signed-in
 *  admin: getAdminContext() re-checks auth.getUser() + the user_roles
 *  admin row, and Postgres RLS (is_admin()) remains the data boundary —
 *  a non-admin cannot mutate reports whatever this code does. The reports
 *  page refetches after a change, replacing revalidatePath. No report
 *  data or behaviour is removed. */
export async function updateReportStatus(formData: FormData): Promise<void> {
  const ctx = await getAdminContext();
  if (ctx.status !== 'ok') throw new Error('Admin role required');

  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  if (!UUID_RE.test(id)) throw new Error('Invalid report id');
  if (!['open', 'resolved', 'dismissed'].includes(status)) throw new Error('Invalid status');

  const { error } = await ctx.supabase.from('reports').update({ status }).eq('id', id);
  if (error) throw new Error(error.message);

  // Migration 202612300002's trigger stamps resolved_at/resolved_by and writes the audit row.
}
