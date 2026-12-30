import Link from 'next/link';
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
import { SETUP_MESSAGE, isSchemaMissing, requireAdminPage } from '@/lib/auth';
import { formatDate, pageRange, parsePage, sanitizeSearch, totalPages } from '@/lib/pagination';

export const dynamic = 'force-dynamic';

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
      <Card padding="sm" className="mb-5">
        <form method="get" className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <Field
            id="q"
            name="q"
            label="Search recipient"
            type="search"
            defaultValue={q}
            placeholder="Recipient name"
            containerClassName="min-w-0 flex-1 sm:min-w-56 sm:max-w-sm"
          />
          <SelectField id="status" name="status" label="Status" defaultValue={status} containerClassName="sm:w-44">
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
      <Notice kind="info" className="mb-5">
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
          <p className="mb-2 text-sm text-stone-600">{(count ?? rows.length).toLocaleString()} letter(s)</p>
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
                        <span className="font-medium text-burgundy-dark">{l.recipient_name}</span>
                        <span className="block break-all font-mono text-xs text-stone-500">{l.legacy_id ?? l.id}</span>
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
                      <td className={`${tdClass} whitespace-nowrap text-stone-600`}>{formatDate(l.created_at)}</td>
                      <td className={`${tdClass} whitespace-nowrap text-stone-600`}>{formatDate(l.opened_at)}</td>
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
