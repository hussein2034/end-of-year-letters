'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Badge, Button, type BadgeTone } from '@letters/ui';
import { cx, focusRingClass } from '@letters/ui/classes';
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
import { SETUP_MESSAGE, checkAdmin, isSchemaMissing, useAdminGuard } from '@/lib/auth';
import { formatDate, pageRange, parsePage, totalPages } from '@/lib/pagination';

const STATUSES = ['open', 'resolved', 'dismissed', 'all'] as const;
type ReportStatus = 'open' | 'resolved' | 'dismissed';

const STATUS_TONES: Record<string, BadgeTone> = {
  open: 'warn',
  resolved: 'success',
  dismissed: 'neutral',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ReportRow {
  id: string;
  letter_id: string | null;
  legacy_id: string | null;
  reason: string | null;
  status: string;
  created_at: string;
}

interface ReportsData {
  rows: ReportRow[];
  count: number | null;
  error: { code?: string; message: string } | null;
  lettersById: Map<string, { recipient_name: string; status: string; owner_id: string }>;
}

function ReportsInner() {
  const ctx = useAdminGuard('/reports');
  const searchParams = useSearchParams();
  const rawStatus = searchParams.get('status');
  const status = STATUSES.includes(rawStatus as (typeof STATUSES)[number]) ? (rawStatus as string) : 'open';
  const page = parsePage(searchParams.get('page') ?? undefined);
  const [data, setData] = useState<ReportsData | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (ctx.status !== 'ok') return;
    const { supabase } = ctx;
    const { from, to } = pageRange(page);
    let cancelled = false;
    if (refresh === 0) setData(null);

    (async () => {
      let query = supabase
        .from('reports')
        .select('id,letter_id,legacy_id,reason,status,created_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(from, to);
      if (status !== 'all') query = query.eq('status', status);

      const { data: reportRows, count, error } = await query;
      const rows = (reportRows ?? []) as ReportRow[];

      // Owner/recipient context for reported letters, without loading message bodies.
      const letterIds = [...new Set(rows.map((r) => r.letter_id).filter((v): v is string => Boolean(v)))];
      const lettersById = new Map<string, { recipient_name: string; status: string; owner_id: string }>();
      if (!error && letterIds.length > 0) {
        const { data: letters } = await supabase
          .from('letters')
          .select('id,recipient_name,status,owner_id')
          .in('id', letterIds);
        for (const l of (letters ?? []) as { id: string; recipient_name: string; status: string; owner_id: string }[]) {
          lettersById.set(l.id, l);
        }
      }

      if (!cancelled) {
        setData({ rows, count, error: error ? { code: error.code, message: error.message } : null, lettersById });
      }
    })().catch((err: unknown) => {
      if (!cancelled) {
        setData({
          rows: [],
          count: null,
          error: { message: err instanceof Error ? err.message : 'Could not load reports.' },
          lettersById: new Map(),
        });
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.status, status, page, refresh]);

  /**
   * Resolve/dismiss/reopen a report from the browser (replaces the old
   * server action, which cannot exist in a static export). Re-verifies the
   * admin role on every call; RLS (admin_all_reports + update(status) grant)
   * is the enforcing boundary — a non-admin update matches zero rows, which
   * the .select() check surfaces as an error instead of silent success.
   * Migration 202612300002's trigger stamps resolved_at/resolved_by and
   * writes the audit row.
   */
  async function updateReportStatus(id: string, nextStatus: ReportStatus) {
    if (!UUID_RE.test(id)) {
      setActionError('Invalid report id.');
      return;
    }
    setBusyKey(`${id}:${nextStatus}`);
    setActionError(null);
    try {
      const verified = await checkAdmin();
      if (verified.status !== 'ok') {
        setActionError(verified.status === 'setup' ? verified.message : 'Admin role required.');
        return;
      }
      const { data: updated, error } = await verified.supabase
        .from('reports')
        .update({ status: nextStatus })
        .eq('id', id)
        .select('id');
      if (error) throw new Error(error.message);
      if (!updated || updated.length === 0) {
        throw new Error('Report was not updated — admin role required (RLS matched no rows).');
      }
      setRefresh((n) => n + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update the report.');
    } finally {
      setBusyKey(null);
    }
  }

  if (ctx.status === 'loading' || (ctx.status === 'ok' && !data)) return <AdminSkeleton variant="table" />;
  if (ctx.status === 'setup') {
    return (
      <AdminShell title="Reports">
        <SetupNotice message={ctx.message} />
      </AdminShell>
    );
  }
  const { rows, count, error, lettersById } = data as ReportsData;

  return (
    <AdminShell title="Reports" email={ctx.email}>
      <div
        className="admin-glass mb-5 inline-flex max-w-full flex-wrap gap-1 p-1.5"
        role="group"
        aria-label="Filter reports by status"
      >
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/reports?status=${s}`}
            aria-current={s === status ? 'page' : undefined}
            className={cx(
              'rounded-full px-4 py-2 text-sm font-semibold capitalize transition duration-150 active:scale-[0.98] motion-reduce:transition-none',
              focusRingClass,
              s === status
                ? 'bg-[linear-gradient(160deg,#6d1626,#4a0c1c)] text-cream shadow-[0_10px_24px_rgba(74,12,28,0.3)]'
                : 'text-ink-soft hover:bg-burgundy/5 hover:text-burgundy',
            )}
          >
            {s}
          </Link>
        ))}
      </div>
      {actionError ? (
        <div className="mb-5">
          <ErrorNotice message={actionError} />
        </div>
      ) : null}

      {error ? (
        isSchemaMissing(error) ? (
          <SetupNotice message={SETUP_MESSAGE} />
        ) : (
          <ErrorNotice message={error.message} />
        )
      ) : rows.length === 0 ? (
        <EmptyState
          title={`No ${status === 'all' ? '' : status + ' '}reports`}
          message={
            status === 'open'
              ? 'Nothing is waiting for review. New reports will appear here.'
              : 'Reports in this state will appear here.'
          }
        />
      ) : (
        <>
          <p className="mb-2.5 text-sm text-ink-soft">
            <strong className="font-serif text-base text-burgundy-dark">{(count ?? rows.length).toLocaleString()}</strong>{' '}
            report(s)
          </p>
          <TableWrap label="Reports">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>Reported</th>
                  <th scope="col" className={thClass}>Reason</th>
                  <th scope="col" className={thClass}>Letter</th>
                  <th scope="col" className={thClass}>Status</th>
                  <th scope="col" className={thClass}>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const letter = r.letter_id ? lettersById.get(r.letter_id) : undefined;
                  return (
                    <tr key={r.id}>
                      <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{formatDate(r.created_at)}</td>
                      <td className={`${tdClass} max-w-xs break-words`}>{r.reason ?? '—'}</td>
                      <td className={tdClass}>
                        {letter ? (
                          <>
                            <span className="font-semibold text-burgundy-dark">To {letter.recipient_name}</span>{' '}
                            <Badge tone="neutral">{letter.status}</Badge>
                            <span className="block break-all font-mono text-xs text-ink-mute">{r.letter_id}</span>
                          </>
                        ) : (
                          <span className="break-all text-ink-mute">{r.legacy_id ?? r.letter_id ?? 'Letter deleted'}</span>
                        )}
                      </td>
                      <td className={tdClass}>
                        <Badge tone={STATUS_TONES[r.status] ?? 'neutral'} dot>
                          {r.status}
                        </Badge>
                      </td>
                      <td className={tdClass}>
                        <div className="flex flex-wrap gap-2">
                          {r.status !== 'resolved' ? (
                            <Button
                              type="button"
                              size="sm"
                              loading={busyKey === `${r.id}:resolved`}
                              disabled={busyKey !== null}
                              onClick={() => updateReportStatus(r.id, 'resolved')}
                            >
                              Resolve
                            </Button>
                          ) : null}
                          {r.status !== 'dismissed' ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              loading={busyKey === `${r.id}:dismissed`}
                              disabled={busyKey !== null}
                              onClick={() => updateReportStatus(r.id, 'dismissed')}
                            >
                              Dismiss
                            </Button>
                          ) : null}
                          {r.status !== 'open' ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              loading={busyKey === `${r.id}:open`}
                              disabled={busyKey !== null}
                              onClick={() => updateReportStatus(r.id, 'open')}
                            >
                              Reopen
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
          <Pagination page={page} pages={totalPages(count)} hrefFor={(p) => `/reports?status=${status}&page=${p}`} />
        </>
      )}
    </AdminShell>
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<AdminSkeleton variant="table" />}>
      <ReportsInner />
    </Suspense>
  );
}
