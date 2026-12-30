import {
  AdminShell,
  EmptyState,
  ErrorNotice,
  Pagination,
  SetupNotice,
  cardClass,
  tableClass,
  tdClass,
  thClass,
} from '@/components/AdminShell';
import { isSchemaMissing, requireAdminPage } from '@/lib/auth';
import { formatDate, pageRange, parsePage, totalPages } from '@/lib/pagination';

export const dynamic = 'force-dynamic';

interface AuditRow {
  id: string;
  actor_id: string | null;
  action: string;
  target: string | null;
  created_at: string;
}

/** Audit log, shown when audit_logs is readable by the admin (migration 002
 *  adds the admin-read policy; before that this renders a setup notice). */
export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const ctx = await requireAdminPage('/audit');
  if (ctx.status === 'setup') {
    return (
      <AdminShell title="Audit log">
        <SetupNotice message={ctx.message} />
      </AdminShell>
    );
  }
  const page = parsePage((await searchParams).page);
  const { from, to } = pageRange(page);

  const { data, count, error } = await ctx.supabase
    .from('audit_logs')
    .select('id,actor_id,action,target,created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);
  const rows = (data ?? []) as AuditRow[];

  const actorIds = [...new Set(rows.map((r) => r.actor_id).filter((v): v is string => Boolean(v)))];
  const actors = new Map<string, string>();
  if (!error && actorIds.length > 0) {
    const { data: profiles } = await ctx.supabase.from('profiles').select('id,email').in('id', actorIds);
    for (const p of (profiles ?? []) as { id: string; email: string }[]) actors.set(p.id, p.email);
  }

  return (
    <AdminShell title="Audit log" email={ctx.email}>
      {error ? (
        isSchemaMissing(error) || error.code === '42501' ? (
          <SetupNotice
            message={`audit_logs is not readable by admins yet. Apply supabase/migrations/202612300002_rpc_security_storage.sql, which adds the admin-read policy. (${error.message})`}
          />
        ) : (
          <ErrorNotice message={error.message} />
        )
      ) : rows.length === 0 ? (
        <EmptyState message="No audit entries yet. Report moderation and other admin actions will appear here." />
      ) : (
        <>
          <p className="mb-2 text-sm text-neutral-600">{(count ?? rows.length).toLocaleString()} entr{(count ?? rows.length) === 1 ? 'y' : 'ies'}</p>
          <div className={cardClass}>
            <table className={tableClass}>
              <thead>
                <tr className="border-b">
                  <th className={thClass}>When</th>
                  <th className={thClass}>Actor</th>
                  <th className={thClass}>Action</th>
                  <th className={thClass}>Target</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className={tdClass}>{formatDate(r.created_at)}</td>
                    <td className={tdClass}>{r.actor_id ? (actors.get(r.actor_id) ?? r.actor_id) : 'System'}</td>
                    <td className={tdClass}>
                      <code className="text-xs">{r.action}</code>
                    </td>
                    <td className={`${tdClass} font-mono text-xs`}>{r.target ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pages={totalPages(count)} hrefFor={(p) => `/audit?page=${p}`} />
        </>
      )}
    </AdminShell>
  );
}
