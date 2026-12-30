'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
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
import { AdminSkeleton } from '@/components/AdminSkeleton';
import { SETUP_MESSAGE, checkAdmin, isSchemaMissing, useAdminGuard } from '@/lib/auth';
import { PAGE_SIZE, csvCell, formatDate, pageRange, parsePage, sanitizeSearch, totalPages } from '@/lib/pagination';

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

interface AccountsData {
  rows: AccountRow[];
  count: number | null;
  error: { code?: string; message: string } | null;
}

const EXPORT_BATCH = 1000;
const EXPORT_MAX_ROWS = 50000; // hard cap so a runaway export cannot stream forever

function AccountsInner() {
  const ctx = useAdminGuard('/accounts');
  const router = useRouter();
  const searchParams = useSearchParams();
  const q = sanitizeSearch(searchParams.get('q') ?? undefined);
  const page = parsePage(searchParams.get('page') ?? undefined);
  const [data, setData] = useState<AccountsData | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    if (ctx.status !== 'ok') return;
    const { supabase } = ctx;
    const { from, to } = pageRange(page);
    let cancelled = false;
    setData(null);

    (async () => {
      let query = supabase
        .from('admin_account_summary')
        .select('id,email,display_name,username,created_at,last_active_at,letters_total,letters_published,letters_opened', {
          count: 'exact',
        })
        .order('created_at', { ascending: false })
        .range(from, to);
      if (q) query = query.or(`email.ilike.%${q}%,display_name.ilike.%${q}%,username.ilike.%${q}%`);

      const { data: rows, count, error } = await query;
      if (!cancelled) {
        setData({ rows: (rows ?? []) as AccountRow[], count, error: error ? { code: error.code, message: error.message } : null });
      }
    })().catch((err: unknown) => {
      if (!cancelled) {
        setData({ rows: [], count: null, error: { message: err instanceof Error ? err.message : 'Could not load accounts.' } });
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.status, q, page]);

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = sanitizeSearch(String(new FormData(event.currentTarget).get('q') ?? ''));
    router.push(value ? `/accounts?q=${encodeURIComponent(value)}` : '/accounts');
  }

  /**
   * Client-side CSV export (replaces the old /accounts/export route handler,
   * which cannot exist in a static export). Re-verifies the admin role first;
   * the rows themselves come from the security_invoker admin_account_summary
   * view, so RLS caps a non-admin at their own row regardless. No letter
   * content is exported.
   */
  async function onExport() {
    setExporting(true);
    setExportError(null);
    try {
      const verified = await checkAdmin();
      if (verified.status !== 'ok') {
        setExportError(
          verified.status === 'setup' ? verified.message : 'Admin role required to export accounts.',
        );
        return;
      }
      const lines = ['id,email,display_name,username,created_at,last_active_at,letters_total,letters_published,letters_opened'];
      for (let from = 0; from < EXPORT_MAX_ROWS; from += EXPORT_BATCH) {
        let query = verified.supabase
          .from('admin_account_summary')
          .select('id,email,display_name,username,created_at,last_active_at,letters_total,letters_published,letters_opened')
          .order('created_at', { ascending: false })
          .range(from, from + EXPORT_BATCH - 1);
        if (q) query = query.or(`email.ilike.%${q}%,display_name.ilike.%${q}%,username.ilike.%${q}%`);

        const { data: batch, error } = await query;
        if (error) throw new Error(error.message);
        const rows = (batch ?? []) as AccountRow[];
        for (const a of rows) {
          lines.push(
            [a.id, a.email, a.display_name, a.username, a.created_at, a.last_active_at, a.letters_total, a.letters_published, a.letters_opened]
              .map(csvCell)
              .join(','),
          );
        }
        if (rows.length < EXPORT_BATCH) break;
      }

      const stamp = new Date().toISOString().slice(0, 10);
      const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/csv; charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `letters-accounts-${stamp}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  }

  if (ctx.status === 'loading' || (ctx.status === 'ok' && !data)) return <AdminSkeleton variant="table" />;
  if (ctx.status === 'setup') {
    return (
      <AdminShell title="Accounts">
        <SetupNotice message={ctx.message} />
      </AdminShell>
    );
  }
  const { rows, count, error } = data as AccountsData;
  const pages = totalPages(count);

  return (
    <AdminShell title="Accounts" email={ctx.email}>
      <Card padding="sm" className="admin-glass mb-5">
        <form onSubmit={onSearch} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <Field
            key={q}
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
          <Button
            type="button"
            variant="secondary"
            loading={exporting}
            onClick={onExport}
            className="sm:ml-auto"
          >
            {exporting ? null : <Download size={16} aria-hidden />}
            {exporting ? 'Exporting…' : `Export CSV${q ? ' (filtered)' : ''}`}
          </Button>
        </form>
      </Card>
      {exportError ? (
        <div className="mb-5">
          <ErrorNotice message={exportError} />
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
          <p className="mb-2.5 text-sm text-ink-soft">
            <strong className="font-serif text-base text-burgundy-dark">{(count ?? rows.length).toLocaleString()}</strong>{' '}
            account{(count ?? rows.length) === 1 ? '' : 's'}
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
                    <td className={`${tdClass} break-all font-semibold text-burgundy-dark`}>{a.email}</td>
                    <td className={tdClass}>{a.display_name ?? '—'}</td>
                    <td className={tdClass}>{a.username ? `@${a.username}` : '—'}</td>
                    <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{formatDate(a.created_at)}</td>
                    <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{formatDate(a.last_active_at)}</td>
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

export default function AccountsPage() {
  return (
    <Suspense fallback={<AdminSkeleton variant="table" />}>
      <AccountsInner />
    </Suspense>
  );
}
