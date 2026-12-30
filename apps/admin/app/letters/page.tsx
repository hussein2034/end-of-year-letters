'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Filter } from 'lucide-react';
import { Badge, Button, Card, Field, Notice, SelectField, type BadgeTone } from '@letters/ui';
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
import { SETUP_MESSAGE, isSchemaMissing, useAdminGuard } from '@/lib/auth';
import { formatDate, pageRange, parsePage, sanitizeSearch, totalPages } from '@/lib/pagination';

const STATUSES = ['all', 'draft', 'published', 'revoked', 'archived'] as const;

const STATUS_TONES: Record<string, BadgeTone> = {
  draft: 'neutral',
  published: 'success',
  revoked: 'danger',
  archived: 'gold',
};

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

interface LettersData {
  rows: LetterRow[];
  count: number | null;
  error: { code?: string; message: string } | null;
  owners: Map<string, { email: string; username: string | null }>;
}

/**
 * Letters oversight. Deliberately selects metadata only — message bodies are
 * never loaded by default in admin. Investigating a specific reported letter's
 * content is a separate, audited decision, not a list view.
 */
function LettersInner() {
  const ctx = useAdminGuard('/letters');
  const router = useRouter();
  const searchParams = useSearchParams();
  const q = sanitizeSearch(searchParams.get('q') ?? undefined);
  const rawStatus = searchParams.get('status');
  const status = STATUSES.includes(rawStatus as (typeof STATUSES)[number]) ? (rawStatus as string) : 'all';
  const page = parsePage(searchParams.get('page') ?? undefined);
  const [data, setData] = useState<LettersData | null>(null);

  useEffect(() => {
    if (ctx.status !== 'ok') return;
    const { supabase } = ctx;
    const { from, to } = pageRange(page);
    let cancelled = false;
    setData(null);

    (async () => {
      let query = supabase
        .from('letters')
        .select('id,legacy_id,owner_id,recipient_name,opening_style,status,is_business,template_key,opened_at,created_at,updated_at', {
          count: 'exact',
        })
        .order('created_at', { ascending: false })
        .range(from, to);
      if (status !== 'all') query = query.eq('status', status);
      if (q) query = query.ilike('recipient_name', `%${q}%`);

      const { data: letterRows, count, error } = await query;
      const rows = (letterRows ?? []) as LetterRow[];

      const ownerIds = [...new Set(rows.map((r) => r.owner_id))];
      const owners = new Map<string, { email: string; username: string | null }>();
      if (!error && ownerIds.length > 0) {
        const { data: profiles } = await supabase.from('profiles').select('id,email,username').in('id', ownerIds);
        for (const p of (profiles ?? []) as { id: string; email: string; username: string | null }[]) owners.set(p.id, p);
      }

      if (!cancelled) {
        setData({ rows, count, error: error ? { code: error.code, message: error.message } : null, owners });
      }
    })().catch((err: unknown) => {
      if (!cancelled) {
        setData({
          rows: [],
          count: null,
          error: { message: err instanceof Error ? err.message : 'Could not load letters.' },
          owners: new Map(),
        });
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.status, q, status, page]);

  function onFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = sanitizeSearch(String(form.get('q') ?? ''));
    const nextStatus = String(form.get('status') ?? 'all');
    const params = new URLSearchParams();
    if (value) params.set('q', value);
    params.set('status', nextStatus);
    router.push(`/letters?${params.toString()}`);
  }

  if (ctx.status === 'loading' || (ctx.status === 'ok' && !data)) return <AdminSkeleton variant="table" />;
  if (ctx.status === 'setup') {
    return (
      <AdminShell title="Letters">
        <SetupNotice message={ctx.message} />
      </AdminShell>
    );
  }
  const { rows, count, error, owners } = data as LettersData;
  const hrefFor = (p: number) =>
    `/letters?${new URLSearchParams({ ...(q ? { q } : {}), status, page: String(p) }).toString()}`;

  return (
    <AdminShell title="Letters" email={ctx.email}>
      <Card padding="sm" className="admin-glass mb-5">
        <form onSubmit={onFilter} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <Field
            key={q}
            id="q"
            name="q"
            label="Search recipient"
            type="search"
            defaultValue={q}
            placeholder="Recipient name"
            containerClassName="min-w-0 flex-1 sm:min-w-56 sm:max-w-sm"
          />
          <SelectField key={status} id="status" name="status" label="Status" defaultValue={status} containerClassName="sm:w-44">
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </SelectField>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit">
              <Filter size={16} aria-hidden /> Filter
            </Button>
            {q || status !== 'all' ? (
              <Link href="/letters" className={buttonClassName({ variant: 'ghost' })}>
                Clear
              </Link>
            ) : null}
          </div>
        </form>
      </Card>
      <Notice kind="info" className="admin-notice-info mb-5 rounded-[20px]">
        Metadata only — letter message bodies are not shown here.
      </Notice>

      {error ? (
        isSchemaMissing(error) ? (
          <SetupNotice message={SETUP_MESSAGE} />
        ) : (
          <ErrorNotice message={error.message} />
        )
      ) : rows.length === 0 ? (
        <EmptyState
          title="No letters found"
          message="No letters match this filter. Try clearing the search or choosing another status."
          action={
            q || status !== 'all' ? (
              <Link href="/letters" className={buttonClassName({ variant: 'secondary', size: 'sm' })}>
                Clear filter
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <p className="mb-2.5 text-sm text-ink-soft">
            <strong className="font-serif text-base text-burgundy-dark">{(count ?? rows.length).toLocaleString()}</strong>{' '}
            letter(s)
          </p>
          <TableWrap label="Letters">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>Recipient</th>
                  <th scope="col" className={thClass}>Owner</th>
                  <th scope="col" className={thClass}>Status</th>
                  <th scope="col" className={thClass}>Style</th>
                  <th scope="col" className={thClass}>Type</th>
                  <th scope="col" className={thClass}>Created</th>
                  <th scope="col" className={thClass}>Opened</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => {
                  const owner = owners.get(l.owner_id);
                  return (
                    <tr key={l.id}>
                      <td className={tdClass}>
                        <span className="font-semibold text-burgundy-dark">{l.recipient_name}</span>
                        <span className="block break-all font-mono text-xs text-ink-mute">{l.legacy_id ?? l.id}</span>
                      </td>
                      <td className={`${tdClass} break-all`}>
                        {owner ? (owner.username ? `@${owner.username}` : owner.email) : l.owner_id}
                      </td>
                      <td className={tdClass}>
                        <Badge tone={STATUS_TONES[l.status] ?? 'neutral'} dot>
                          {l.status}
                        </Badge>
                      </td>
                      <td className={`${tdClass} capitalize`}>{l.opening_style}</td>
                      <td className={tdClass}>
                        {l.is_business ? (
                          <Badge tone="gold">Business{l.template_key ? ` · ${l.template_key}` : ''}</Badge>
                        ) : (
                          <Badge tone="burgundy">Personal</Badge>
                        )}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{formatDate(l.created_at)}</td>
                      <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{formatDate(l.opened_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
          <Pagination page={page} pages={totalPages(count)} hrefFor={hrefFor} />
        </>
      )}
    </AdminShell>
  );
}

export default function LettersPage() {
  return (
    <Suspense fallback={<AdminSkeleton variant="table" />}>
      <LettersInner />
    </Suspense>
  );
}
