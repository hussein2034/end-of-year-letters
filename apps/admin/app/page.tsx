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
import { buttonClassName } from '@letters/ui/classes';
import { SETUP_MESSAGE, isSchemaMissing, requireAdminPage } from '@/lib/auth';
import { formatDate } from '@/lib/pagination';

export const dynamic = 'force-dynamic';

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

export default async function OverviewPage() {
  const ctx = await requireAdminPage('/');
  if (ctx.status === 'setup') {
    return (
      <AdminShell title="Overview">
        <SetupNotice message={ctx.message} />
      </AdminShell>
    );
  }
  const { supabase } = ctx;

  // Preferred: single-row admin_overview_stats view (migration 202612300002).
  // Fallback: head-count queries so the page still works on 202612300001 alone.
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
  const recentAccounts = (recent?.data ?? []) as RecentAccount[];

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

          <div className="mb-3 mt-10 flex flex-wrap items-center gap-3">
            <h2 className="mr-auto font-serif text-xl font-bold text-burgundy-dark">Newest accounts</h2>
            <Link href="/accounts" className={buttonClassName({ variant: 'secondary', size: 'sm' })}>
              View all accounts
            </Link>
          </div>
          {recent?.error ? (
            <ErrorNotice message={recent.error.message} />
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
                      <td className={`${tdClass} font-medium text-burgundy-dark`}>{a.email}</td>
                      <td className={tdClass}>{a.username ? `@${a.username}` : '—'}</td>
                      <td className={`${tdClass} whitespace-nowrap text-stone-600`}>{formatDate(a.created_at)}</td>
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
