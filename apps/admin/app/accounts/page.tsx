import Link from 'next/link';
import { Download, Search } from 'lucide-react';
import { Button, Card, Field } from '@letters/ui';
import { buttonClassName } from '@letters/ui/classes';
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
      <Card padding="sm" className="mb-5">
        <form method="get" className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <Field
            id="q"
            name="q"
            label="Search accounts"
            type="search"
            defaultValue={q}
            placeholder="Email, name or username"
            containerClassName="min-w-0 flex-1 sm:min-w-64 sm:max-w-md"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit">
              <Search size={16} aria-hidden /> Search
            </Button>
            {q ? (
              <Link href="/accounts" className={buttonClassName({ variant: 'ghost' })}>
                Clear
              </Link>
            ) : null}
          </div>
          <a href={exportHref} className={buttonClassName({ variant: 'secondary', className: 'sm:ml-auto' })}>
            <Download size={16} aria-hidden /> Export CSV{q ? ' (filtered)' : ''}
          </a>
        </form>
      </Card>

      {error ? (
        isSchemaMissing(error) ? (
          <SetupNotice message={SETUP_MESSAGE} />
        ) : (
          <ErrorNotice message={error.message} />
        )
      ) : rows.length === 0 ? (
        <EmptyState
          title={q ? 'No matching accounts' : 'No accounts yet'}
          message={q ? `No accounts match “${q}”. Try a different search.` : 'Registered accounts will appear here.'}
          action={
            q ? (
              <Link href="/accounts" className={buttonClassName({ variant: 'secondary', size: 'sm' })}>
                Clear search
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <p className="mb-2 text-sm text-stone-600">
            {(count ?? rows.length).toLocaleString()} account{(count ?? rows.length) === 1 ? '' : 's'}
            {q ? ` matching “${q}”` : ''} · {PAGE_SIZE} per page
          </p>
          <TableWrap label="Accounts">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>Email</th>
                  <th scope="col" className={thClass}>Name</th>
                  <th scope="col" className={thClass}>Username</th>
                  <th scope="col" className={thClass}>Joined</th>
                  <th scope="col" className={thClass}>Last active</th>
                  <th scope="col" className={`${thClass} text-right`}>Letters</th>
                  <th scope="col" className={`${thClass} text-right`}>Published</th>
                  <th scope="col" className={`${thClass} text-right`}>Opened</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id}>
                    <td className={`${tdClass} break-all font-medium text-burgundy-dark`}>{a.email}</td>
                    <td className={tdClass}>{a.display_name ?? '—'}</td>
                    <td className={tdClass}>{a.username ? `@${a.username}` : '—'}</td>
                    <td className={`${tdClass} whitespace-nowrap text-stone-600`}>{formatDate(a.created_at)}</td>
                    <td className={`${tdClass} whitespace-nowrap text-stone-600`}>{formatDate(a.last_active_at)}</td>
                    <td className={`${tdClass} text-right tabular-nums`}>{Number(a.letters_total).toLocaleString()}</td>
                    <td className={`${tdClass} text-right tabular-nums`}>{Number(a.letters_published).toLocaleString()}</td>
                    <td className={`${tdClass} text-right tabular-nums`}>{Number(a.letters_opened).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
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
