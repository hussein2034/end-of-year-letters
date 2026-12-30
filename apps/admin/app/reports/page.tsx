import Link from 'next/link';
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
import { SETUP_MESSAGE, isSchemaMissing, requireAdminPage } from '@/lib/auth';
import { formatDate, pageRange, parsePage, totalPages } from '@/lib/pagination';
import { updateReportStatus } from './actions';

export const dynamic = 'force-dynamic';

const STATUSES = ['open', 'resolved', 'dismissed', 'all'] as const;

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
      <div className="mb-4 flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/reports?status=${s}`}
            aria-current={s === status ? 'page' : undefined}
            className={`rounded-full px-4 py-1.5 text-sm font-medium capitalize ${
              s === status ? 'bg-burgundy text-white' : 'border border-[#e0d2ae] bg-white'
            }`}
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
        <EmptyState message={`No ${status === 'all' ? '' : status + ' '}reports.`} />
      ) : (
        <>
          <p className="mb-2 text-sm text-neutral-600">{(count ?? rows.length).toLocaleString()} report(s)</p>
          <div className={cardClass}>
            <table className={tableClass}>
              <thead>
                <tr className="border-b">
                  <th className={thClass}>Reported</th>
                  <th className={thClass}>Reason</th>
                  <th className={thClass}>Letter</th>
                  <th className={thClass}>Status</th>
                  <th className={thClass}>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const letter = r.letter_id ? lettersById.get(r.letter_id) : undefined;
                  return (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className={tdClass}>{formatDate(r.created_at)}</td>
                      <td className={`${tdClass} max-w-xs`}>{r.reason ?? '—'}</td>
                      <td className={tdClass}>
                        {letter ? (
                          <>
                            To {letter.recipient_name} · {letter.status}
                            <span className="block font-mono text-xs text-neutral-500">{r.letter_id}</span>
                          </>
                        ) : (
                          <span className="text-neutral-500">{r.legacy_id ?? r.letter_id ?? 'Letter deleted'}</span>
                        )}
                      </td>
                      <td className={`${tdClass} capitalize`}>{r.status}</td>
                      <td className={tdClass}>
                        <div className="flex flex-wrap gap-2">
                          {r.status !== 'resolved' ? (
                            <form action={updateReportStatus}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="status" value="resolved" />
                              <button type="submit" className="rounded-lg bg-burgundy px-3 py-1.5 text-xs font-semibold text-white">
                                Resolve
                              </button>
                            </form>
                          ) : null}
                          {r.status !== 'dismissed' ? (
                            <form action={updateReportStatus}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="status" value="dismissed" />
                              <button
                                type="submit"
                                className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-semibold"
                              >
                                Dismiss
                              </button>
                            </form>
                          ) : null}
                          {r.status !== 'open' ? (
                            <form action={updateReportStatus}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="status" value="open" />
                              <button type="submit" className="rounded-lg px-3 py-1.5 text-xs font-semibold text-burgundy underline">
                                Reopen
                              </button>
                            </form>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pages={totalPages(count)} hrefFor={(p) => `/reports?status=${status}&page=${p}`} />
        </>
      )}
    </AdminShell>
  );
}
