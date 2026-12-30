'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Flag, Mail, MailOpen, MapPin, ScrollText, Send, Users } from 'lucide-react';
import {
  AdminShell,
  EmptyState,
  ErrorNotice,
  SetupNotice,
  StatCard,
  TableWrap,
  tableClass,
  tdClass,
  thClass,
} from '@/components/AdminShell';
import { AdminSkeleton } from '@/components/AdminSkeleton';
import { buttonClassName } from '@letters/ui/classes';
import { SETUP_MESSAGE, isSchemaMissing, useAdminGuard } from '@/lib/auth';
import { formatDate } from '@/lib/pagination';

interface OverviewStats {
  users: number;
  letters: number;
  lettersPublished: number;
  lettersOpened: number;
  reportsOpen: number;
  reportsTotal: number;
  visits: number;
}

interface RecentAccount {
  id: string;
  email: string;
  display_name: string | null;
  username: string | null;
  created_at: string;
  letters_total: number;
  letters_published: number;
  letters_opened: number;
}

interface OverviewData {
  stats: OverviewStats | null;
  loadError: string | null;
  recentAccounts: RecentAccount[];
  recentError: string | null;
}

export default function OverviewPage() {
  const ctx = useAdminGuard('/');
  const [data, setData] = useState<OverviewData | null>(null);

  useEffect(() => {
    if (ctx.status !== 'ok') return;
    const { supabase } = ctx;
    let cancelled = false;

    (async () => {
      // Preferred: single-row admin_overview_stats view (migration 202612300002,
      // security_invoker so RLS applies). Fallback: head-count queries so the
      // page still works on 202612300001 alone.
      let stats: OverviewStats | null = null;
      let loadError: string | null = null;

      const view = await supabase.from('admin_overview_stats').select('*').maybeSingle();
      if (!view.error && view.data) {
        const d = view.data as Record<string, unknown>;
        const num = (k: string) => Number(d[k] ?? 0);
        stats = {
          users: num('users'),
          letters: num('letters'),
          lettersPublished: num('letters_published'),
          lettersOpened: num('letters_opened'),
          reportsOpen: num('reports_open'),
          reportsTotal: num('reports_total'),
          visits: num('visits'),
        };
      } else {
        const head = (table: string) => supabase.from(table).select('id', { count: 'exact', head: true });
        const [users, letters, published, opened, reportsOpen, reportsTotal, visitRows] = await Promise.all([
          head('profiles'),
          head('letters'),
          head('letters').eq('status', 'published'),
          head('letters').not('opened_at', 'is', null),
          head('reports').eq('status', 'open'),
          head('reports'),
          supabase.from('visits').select('count').limit(10000),
        ]);
        const firstError = [users, letters, published, opened, reportsOpen, reportsTotal, visitRows].find((r) => r.error)?.error;
        if (firstError) {
          loadError = isSchemaMissing(firstError) ? SETUP_MESSAGE : firstError.message;
        } else {
          const visitData = (visitRows.data ?? []) as { count: number }[];
          stats = {
            users: users.count ?? 0,
            letters: letters.count ?? 0,
            lettersPublished: published.count ?? 0,
            lettersOpened: opened.count ?? 0,
            reportsOpen: reportsOpen.count ?? 0,
            reportsTotal: reportsTotal.count ?? 0,
            visits: visitData.reduce((sum, r) => sum + Number(r.count ?? 0), 0),
          };
        }
      }

      const recent = stats
        ? await supabase
            .from('admin_account_summary')
            .select('id,email,display_name,username,created_at,letters_total,letters_published,letters_opened')
            .order('created_at', { ascending: false })
            .limit(5)
        : null;

      if (!cancelled) {
        setData({
          stats,
          loadError,
          recentAccounts: (recent?.data ?? []) as RecentAccount[],
          recentError: recent?.error?.message ?? null,
        });
      }
    })().catch((err: unknown) => {
      if (!cancelled) {
        setData({
          stats: null,
          loadError: err instanceof Error ? err.message : 'Could not load the overview.',
          recentAccounts: [],
          recentError: null,
        });
      }
    });

    return () => {
      cancelled = true;
    };
    // ctx identity changes once (loading -> ok); supabase client is a singleton.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.status]);

  if (ctx.status === 'loading' || (ctx.status === 'ok' && !data)) return <AdminSkeleton variant="overview" />;
  if (ctx.status === 'setup') {
    return (
      <AdminShell title="Overview">
        <SetupNotice message={ctx.message} />
      </AdminShell>
    );
  }
  const { stats, loadError, recentAccounts, recentError } = data as OverviewData;

  const cards = stats
    ? [
        { label: 'Users', value: stats.users, href: '/accounts', icon: <Users size={16} aria-hidden />, hint: 'View accounts' },
        { label: 'Letters', value: stats.letters, href: '/letters', icon: <Mail size={16} aria-hidden />, hint: 'All statuses' },
        {
          label: 'Published',
          value: stats.lettersPublished,
          href: '/letters?status=published',
          icon: <Send size={16} aria-hidden />,
          hint: 'Live letters',
        },
        { label: 'Opened', value: stats.lettersOpened, href: '/letters', icon: <MailOpen size={16} aria-hidden />, hint: 'Read by recipients' },
        {
          label: 'Open reports',
          value: stats.reportsOpen,
          href: '/reports?status=open',
          icon: <Flag size={16} aria-hidden />,
          hint: 'Needs review',
        },
        {
          label: 'Reports (total)',
          value: stats.reportsTotal,
          href: '/reports',
          icon: <ScrollText size={16} aria-hidden />,
          hint: 'All time',
        },
        { label: 'Visits', value: stats.visits, href: '/locations', icon: <MapPin size={16} aria-hidden />, hint: 'By location' },
      ]
    : [];

  return (
    <AdminShell title="Overview" email={ctx.email}>
      {loadError ? (
        loadError === SETUP_MESSAGE ? (
          <SetupNotice message={loadError} />
        ) : (
          <ErrorNotice message={loadError} />
        )
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {cards.map((card) => (
              <StatCard key={card.label} label={card.label} value={card.value} href={card.href} icon={card.icon} hint={card.hint} />
            ))}
          </div>

          <div className="mb-3.5 mt-11 flex flex-wrap items-end gap-3">
            <div className="mr-auto">
              <p className="admin-eyebrow">Latest</p>
              <h2 className="mt-1 font-serif text-2xl font-bold leading-tight text-burgundy-dark">Newest accounts</h2>
            </div>
            <Link href="/accounts" className={buttonClassName({ variant: 'secondary', size: 'sm' })}>
              View all accounts
            </Link>
          </div>
          {recentError ? (
            <ErrorNotice message={recentError} />
          ) : recentAccounts.length === 0 ? (
            <EmptyState title="No accounts yet" message="New sign-ups will appear here as soon as people register." />
          ) : (
            <TableWrap label="Newest accounts">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th scope="col" className={thClass}>Email</th>
                    <th scope="col" className={thClass}>Username</th>
                    <th scope="col" className={thClass}>Joined</th>
                    <th scope="col" className={`${thClass} text-right`}>Letters</th>
                    <th scope="col" className={`${thClass} text-right`}>Published</th>
                    <th scope="col" className={`${thClass} text-right`}>Opened</th>
                  </tr>
                </thead>
                <tbody>
                  {recentAccounts.map((a) => (
                    <tr key={a.id}>
                      <td className={`${tdClass} font-semibold text-burgundy-dark`}>{a.email}</td>
                      <td className={tdClass}>{a.username ? `@${a.username}` : '—'}</td>
                      <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{formatDate(a.created_at)}</td>
                      <td className={`${tdClass} text-right tabular-nums`}>{Number(a.letters_total).toLocaleString()}</td>
                      <td className={`${tdClass} text-right tabular-nums`}>{Number(a.letters_published).toLocaleString()}</td>
                      <td className={`${tdClass} text-right tabular-nums`}>{Number(a.letters_opened).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </>
      )}
    </AdminShell>
  );
}
