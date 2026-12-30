'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Badge } from '@letters/ui';
import {
  AdminShell,
  EmptyState,
  ErrorNotice,
  Pagination,
  SetupNotice,
  TableWrap,
  tableClass,
  tdClass,
  thClass,
} from '@/components/AdminShell';
import { AdminSkeleton } from '@/components/AdminSkeleton';
import { isSchemaMissing, useAdminGuard } from '@/lib/auth';
import { formatDate, pageRange, parsePage, totalPages } from '@/lib/pagination';

interface AuditRow {
  id: string;
  actor_id: string | null;
  action: string;
  target: string | null;
  created_at: string;
}

interface AuditData {
  rows: AuditRow[];
  count: number | null;
  error: { code?: string; message: string } | null;
  actors: Map<string, string>;
}

/** Audit log, shown when audit_logs is readable by the admin (migration 002
 *  adds the admin-read policy; before that this renders a setup notice). */
function AuditInner() {
  const ctx = useAdminGuard('/audit');
  const searchParams = useSearchParams();
  const page = parsePage(searchParams.get('page') ?? undefined);
  const [data, setData] = useState<AuditData | null>(null);

  useEffect(() => {
    if (ctx.status !== 'ok') return;
    const { supabase } = ctx;
    const { from, to } = pageRange(page);
    let cancelled = false;
    setData(null);

    (async () => {
      const { data: auditRows, count, error } = await supabase
        .from('audit_logs')
        .select('id,actor_id,action,target,created_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(from, to);
      const rows = (auditRows ?? []) as AuditRow[];

      const actorIds = [...new Set(rows.map((r) => r.actor_id).filter((v): v is string => Boolean(v)))];
      const actors = new Map<string, string>();
      if (!error && actorIds.length > 0) {
        const { data: profiles } = await supabase.from('profiles').select('id,email').in('id', actorIds);
        for (const p of (profiles ?? []) as { id: string; email: string }[]) actors.set(p.id, p.email);
      }

      if (!cancelled) {
        setData({ rows, count, error: error ? { code: error.code, message: error.message } : null, actors });
      }
    })().catch((err: unknown) => {
      if (!cancelled) {
        setData({
          rows: [],
          count: null,
          error: { message: err instanceof Error ? err.message : 'Could not load the audit log.' },
          actors: new Map(),
        });
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.status, page]);

  if (ctx.status === 'loading' || (ctx.status === 'ok' && !data)) return <AdminSkeleton variant="table" />;
  if (ctx.status === 'setup') {
    return (
      <AdminShell title="Audit log">
        <SetupNotice message={ctx.message} />
      </AdminShell>
    );
  }
  const { rows, count, error, actors } = data as AuditData;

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
        <EmptyState
          title="No audit entries yet"
          message="Report moderation and other admin actions will appear here as they happen."
        />
      ) : (
        <>
          <p className="mb-2.5 text-sm text-ink-soft">
            <strong className="font-serif text-base text-burgundy-dark">{(count ?? rows.length).toLocaleString()}</strong>{' '}
            entr{(count ?? rows.length) === 1 ? 'y' : 'ies'}
          </p>
          <TableWrap label="Audit log">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>When</th>
                  <th scope="col" className={thClass}>Actor</th>
                  <th scope="col" className={thClass}>Action</th>
                  <th scope="col" className={thClass}>Target</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{formatDate(r.created_at)}</td>
                    <td className={`${tdClass} break-all`}>
                      {r.actor_id ? (
                        (actors.get(r.actor_id) ?? r.actor_id)
                      ) : (
                        <Badge tone="gold">System</Badge>
                      )}
                    </td>
                    <td className={tdClass}>
                      <code className="rounded-full border border-gold-bright/40 bg-cream-deep/70 px-2.5 py-1 font-mono text-xs font-medium text-burgundy">{r.action}</code>
                    </td>
                    <td className={`${tdClass} break-all font-mono text-xs text-ink-soft`}>{r.target ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <Pagination page={page} pages={totalPages(count)} hrefFor={(p) => `/audit?page=${p}`} />
        </>
      )}
    </AdminShell>
  );
}

export default function AuditPage() {
  return (
    <Suspense fallback={<AdminSkeleton variant="table" />}>
      <AuditInner />
    </Suspense>
  );
}
