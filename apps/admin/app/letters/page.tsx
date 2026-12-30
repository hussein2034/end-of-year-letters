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
import { formatDate, pageRange, parsePage, sanitizeSearch, totalPages } from '@/lib/pagination';

export const dynamic = 'force-dynamic';

const STATUSES = ['all', 'draft', 'published', 'revoked', 'archived'] as const;

interface LetterRow {
  id: string;
  legacy_id: string | null;
  owner_id: string;
  recipient_name: string;
  opening_style: string;
  status: string;
  is_business: boolean;
  template_key: string | null;
  opened_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Letters oversight. Deliberately selects metadata only — message bodies are
 * never loaded by default in admin. Investigating a specific reported letter's
 * content is a separate, audited decision, not a list view.
 */
export default async function LettersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const ctx = await requireAdminPage('/letters');
  if (ctx.status === 'setup') {
    return (
      <AdminShell title="Letters">
        <SetupNotice message={ctx.message} />
      </AdminShell>
    );
  }
  const params = await searchParams;
  const q = sanitizeSearch(params.q);
  const status = STATUSES.includes(params.status as (typeof STATUSES)[number]) ? (params.status as string) : 'all';
  const page = parsePage(params.page);
  const { from, to } = pageRange(page);

  let query = ctx.supabase
    .from('letters')
    .select('id,legacy_id,owner_id,recipient_name,opening_style,status,is_business,template_key,opened_at,created_at,updated_at', {
      count: 'exact',
    })
    .order('created_at', { ascending: false })
    .range(from, to);
  if (status !== 'all') query = query.eq('status', status);
  if (q) query = query.ilike('recipient_name', `%${q}%`);

  const { data, count, error } = await query;
  const rows = (data ?? []) as LetterRow[];

  const ownerIds = [...new Set(rows.map((r) => r.owner_id))];
  const owners = new Map<string, { email: string; username: string | null }>();
  if (!error && ownerIds.length > 0) {
    const { data: profiles } = await ctx.supabase.from('profiles').select('id,email,username').in('id', ownerIds);
    for (const p of (profiles ?? []) as { id: string; email: string; username: string | null }[]) owners.set(p.id, p);
  }

  const hrefFor = (p: number) =>
    `/letters?${new URLSearchParams({ ...(q ? { q } : {}), status, page: String(p) }).toString()}`;

  return (
    <AdminShell title="Letters" email={ctx.email}>
      <form method="get" className="mb-4 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="q">
          Search recipient name
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Search recipient name"
          className="min-w-56 rounded-xl border border-neutral-300 bg-white px-3 py-2 outline-none focus:border-burgundy"
        />
        <label className="sr-only" htmlFor="status">
          Status
        </label>
        <select
          id="status"
          name="status"
          defaultValue={status}
          className="rounded-xl border border-neutral-300 bg-white px-3 py-2 capitalize"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-xl bg-burgundy px-4 py-2 font-semibold text-white">
          Filter
        </button>
        {q || status !== 'all' ? (
          <Link href="/letters" className="text-sm font-medium text-burgundy underline">
            Clear
          </Link>
        ) : null}
      </form>
      <p className="mb-3 text-sm text-neutral-600">Metadata only — letter message bodies are not shown here.</p>

      {error ? (
        isSchemaMissing(error) ? (
          <SetupNotice message={SETUP_MESSAGE} />
        ) : (
          <ErrorNotice message={error.message} />
        )
      ) : rows.length === 0 ? (
        <EmptyState message="No letters match this filter." />
      ) : (
        <>
          <p className="mb-2 text-sm text-neutral-600">{(count ?? rows.length).toLocaleString()} letter(s)</p>
          <div className={cardClass}>
            <table className={tableClass}>
              <thead>
                <tr className="border-b">
                  <th className={thClass}>Recipient</th>
                  <th className={thClass}>Owner</th>
                  <th className={thClass}>Status</th>
                  <th className={thClass}>Style</th>
                  <th className={thClass}>Type</th>
                  <th className={thClass}>Created</th>
                  <th className={thClass}>Opened</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => {
                  const owner = owners.get(l.owner_id);
                  return (
                    <tr key={l.id} className="border-b last:border-0">
                      <td className={tdClass}>
                        {l.recipient_name}
                        <span className="block font-mono text-xs text-neutral-500">{l.legacy_id ?? l.id}</span>
                      </td>
                      <td className={tdClass}>{owner ? (owner.username ? `@${owner.username}` : owner.email) : l.owner_id}</td>
                      <td className={`${tdClass} capitalize`}>{l.status}</td>
                      <td className={`${tdClass} capitalize`}>{l.opening_style}</td>
                      <td className={tdClass}>{l.is_business ? `Business${l.template_key ? ` · ${l.template_key}` : ''}` : 'Personal'}</td>
                      <td className={tdClass}>{formatDate(l.created_at)}</td>
                      <td className={tdClass}>{formatDate(l.opened_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pages={totalPages(count)} hrefFor={hrefFor} />
        </>
      )}
    </AdminShell>
  );
}
