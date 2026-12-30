import Link from 'next/link';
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
import { SETUP_MESSAGE, isSchemaMissing, requireAdminPage } from '@/lib/auth';
import { formatDate, pageRange, parsePage, totalPages } from '@/lib/pagination';
import { updateReportStatus } from './actions';

export const dynamic = 'force-dynamic';

const STATUSES = ['open', 'resolved', 'dismissed', 'all'] as const;

const STATUS_TONES: Record<string, BadgeTone> = {
  open: 'warn',
  resolved: 'success',
  dismissed: 'neutral',
};

interface ReportRow {
  id: string;
  letter_id: string | null;
  legacy_id: string | null;
  reason: string | null;
  status: string;
  created_at: string;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const ctx = await requireAdminPage('/reports');
  if (ctx.status === 'setup') {
    return (
      <AdminShell title="Reports">
        <SetupNotice message={ctx.message} />
      </AdminShell>
    );
  }
  const params = await searchParams;
  const status = STATUSES.includes(params.status as (typeof STATUSES)[number]) ? (params.status as string) : 'open';
  const page = parsePage(params.page);
  const { from, to } = pageRange(page);

  let query = ctx.supabase
    .from('reports')
    .select('id,letter_id,legacy_id,reason,status,created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);
  if (status !== 'all') query = query.eq('status', status);

  const { data, count, error } = await query;
  const rows = (data ?? []) as ReportRow[];

  // Owner/recipient context for reported letters, without loading message bodies.
  const letterIds = [...new Set(rows.map((r) => r.letter_id).filter((v): v is string => Boolean(v)))];
  const lettersById = new Map<string, { recipient_name: string; status: string; owner_id: string }>();
  if (!error && letterIds.length > 0) {
    const { data: letters } = await ctx.supabase
      .from('letters')
      .select('id,recipient_name,status,owner_id')
      .in('id', letterIds);
    for (const l of (letters ?? []) as { id: string; recipient_name: string; status: string; owner_id: string }[]) {
      lettersById.set(l.id, l);
    }
  }

  return (
    <AdminShell title="Reports" email={ctx.email}>
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filter reports by status">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/reports?status=${s}`}
            aria-current={s === status ? 'page' : undefined}
            className={cx(
              'rounded-full px-4 py-2 text-sm font-medium capitalize transition-colors',
              focusRingClass,
              s === status
                ? 'bg-burgundy text-white shadow-sm'
                : 'border border-[#e0d2ae] bg-white/85 text-stone-700 hover:border-burgundy/50 hover:text-burgundy',
            )}
          >
            {s}
          </Link>
        ))}
      </div>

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
          <p className="mb-2 text-sm text-stone-600">{(count ?? rows.length).toLocaleString()} report(s)</p>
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
                      <td className={`${tdClass} whitespace-nowrap text-stone-600`}>{formatDate(r.created_at)}</td>
                      <td className={`${tdClass} max-w-xs break-words`}>{r.reason ?? '—'}</td>
                      <td className={tdClass}>
                        {letter ? (
                          <>
                            <span className="font-medium text-burgundy-dark">To {letter.recipient_name}</span>{' '}
                            <Badge tone="neutral">{letter.status}</Badge>
                            <span className="block break-all font-mono text-xs text-stone-500">{r.letter_id}</span>
                          </>
                        ) : (
                          <span className="break-all text-stone-500">{r.legacy_id ?? r.letter_id ?? 'Letter deleted'}</span>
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
                            <form action={updateReportStatus}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="status" value="resolved" />
                              <Button type="submit" size="sm">
                                Resolve
                              </Button>
                            </form>
                          ) : null}
                          {r.status !== 'dismissed' ? (
                            <form action={updateReportStatus}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="status" value="dismissed" />
                              <Button type="submit" size="sm" variant="secondary">
                                Dismiss
                              </Button>
                            </form>
                          ) : null}
                          {r.status !== 'open' ? (
                            <form action={updateReportStatus}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="status" value="open" />
                              <Button type="submit" size="sm" variant="ghost">
                                Reopen
                              </Button>
                            </form>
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
