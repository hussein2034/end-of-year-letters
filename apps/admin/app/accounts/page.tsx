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
import { PAGE_SIZE, formatDate, pageRange, parsePage, sanitizeSearch, totalPages } from '@/lib/pagination';

export const dynamic = 'force-dynamic';

interface AccountRow {
  id: string;
  email: string;
  display_name: string | null;
  username: string | null;
  created_at: string;
  last_active_at: string | null;
  letters_total: number;
  letters_published: number;
  letters_opened: number;
}

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const ctx = await requireAdminPage('/accounts');
  if (ctx.status === 'setup') {
    return (
      <AdminShell title="Accounts">
        <SetupNotice message={ctx.message} />
      </AdminShell>
    );
  }
  const params = await searchParams;
  const q = sanitizeSearch(params.q);
  const page = parsePage(params.page);
  const { from, to } = pageRange(page);

  let query = ctx.supabase
    .from('admin_account_summary')
    .select('id,email,display_name,username,created_at,last_active_at,letters_total,letters_published,letters_opened', {
      count: 'exact',
    })
    .order('created_at', { ascending: false })
    .range(from, to);
  if (q) query = query.or(`email.ilike.%${q}%,display_name.ilike.%${q}%,username.ilike.%${q}%`);

  const { data, count, error } = await query;
  const rows = (data ?? []) as AccountRow[];
  const pages = totalPages(count);
  const exportHref = `/accounts/export${q ? `?q=${encodeURIComponent(q)}` : ''}`;

  return (
    <AdminShell title="Accounts" email={ctx.email}>
      <form method="get" className="mb-4 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="q">
          Search accounts
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Search email, name or username"
          className="min-w-64 flex-1 rounded-xl border border-neutral-300 bg-white px-3 py-2 outline-none focus:border-burgundy sm:flex-none"
        />
        <button type="submit" className="rounded-xl bg-burgundy px-4 py-2 font-semibold text-white">
          Search
        </button>
        {q ? (
          <Link href="/accounts" className="text-sm font-medium text-burgundy underline">
            Clear
          </Link>
        ) : null}
        <a
          href={exportHref}
          className="ml-auto rounded-xl border border-burgundy px-4 py-2 text-sm font-semibold text-burgundy"
        >
          Export CSV{q ? ' (filtered)' : ''}
        </a>
      </form>

      {error ? (
        isSchemaMissing(error) ? (
          <SetupNotice message={SETUP_MESSAGE} />
        ) : (
          <ErrorNotice message={error.message} />
        )
      ) : rows.length === 0 ? (
        <EmptyState message={q ? `No accounts match “${q}”.` : 'No accounts yet.'} />
      ) : (
        <>
          <p className="mb-2 text-sm text-neutral-600">
            {(count ?? rows.length).toLocaleString()} account{(count ?? rows.length) === 1 ? '' : 's'}
            {q ? ` matching “${q}”` : ''} · {PAGE_SIZE} per page
          </p>
          <div className={cardClass}>
            <table className={tableClass}>
              <thead>
                <tr className="border-b">
                  <th className={thClass}>Email</th>
                  <th className={thClass}>Name</th>
                  <th className={thClass}>Username</th>
                  <th className={thClass}>Joined</th>
                  <th className={thClass}>Last active</th>
                  <th className={thClass}>Letters</th>
                  <th className={thClass}>Published</th>
                  <th className={thClass}>Opened</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-b last:border-0">
                    <td className={tdClass}>{a.email}</td>
                    <td className={tdClass}>{a.display_name ?? '—'}</td>
                    <td className={tdClass}>{a.username ? `@${a.username}` : '—'}</td>
                    <td className={tdClass}>{formatDate(a.created_at)}</td>
                    <td className={tdClass}>{formatDate(a.last_active_at)}</td>
                    <td className={tdClass}>{Number(a.letters_total)}</td>
                    <td className={tdClass}>{Number(a.letters_published)}</td>
                    <td className={tdClass}>{Number(a.letters_opened)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            pages={pages}
            hrefFor={(p) => `/accounts?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) }).toString()}`}
          />
        </>
      )}
    </AdminShell>
  );
}
