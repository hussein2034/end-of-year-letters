import Link from 'next/link';
import { AdminShell, EmptyState, ErrorNotice, SetupNotice, cardClass, tableClass, tdClass, thClass } from '@/components/AdminShell';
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
        { label: 'Users', value: stats.users, href: '/accounts' },
        { label: 'Letters', value: stats.letters, href: '/letters' },
        { label: 'Published', value: stats.lettersPublished, href: '/letters?status=published' },
        { label: 'Opened', value: stats.lettersOpened, href: '/letters' },
        { label: 'Open reports', value: stats.reportsOpen, href: '/reports?status=open' },
        { label: 'Reports (total)', value: stats.reportsTotal, href: '/reports' },
        { label: 'Visits', value: stats.visits, href: '/locations' },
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
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {cards.map((card) => (
              <Link key={card.label} href={card.href} className="rounded-2xl bg-white p-5 shadow-sm hover:ring-1 hover:ring-burgundy">
                <p className="text-sm text-neutral-600">{card.label}</p>
                <p className="mt-1 text-3xl font-bold">{card.value.toLocaleString()}</p>
              </Link>
            ))}
          </div>

          <h2 className="mb-3 mt-8 text-lg font-semibold">Newest accounts</h2>
          {recent?.error ? (
            <ErrorNotice message={recent.error.message} />
          ) : recentAccounts.length === 0 ? (
            <EmptyState message="No accounts yet." />
          ) : (
            <div className={cardClass}>
              <table className={tableClass}>
                <thead>
                  <tr className="border-b">
                    <th className={thClass}>Email</th>
                    <th className={thClass}>Username</th>
                    <th className={thClass}>Joined</th>
                    <th className={thClass}>Letters</th>
                    <th className={thClass}>Published</th>
                    <th className={thClass}>Opened</th>
                  </tr>
                </thead>
                <tbody>
                  {recentAccounts.map((a) => (
                    <tr key={a.id} className="border-b last:border-0">
                      <td className={tdClass}>{a.email}</td>
                      <td className={tdClass}>{a.username ? `@${a.username}` : '—'}</td>
                      <td className={tdClass}>{formatDate(a.created_at)}</td>
                      <td className={tdClass}>{Number(a.letters_total)}</td>
                      <td className={tdClass}>{Number(a.letters_published)}</td>
                      <td className={tdClass}>{Number(a.letters_opened)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </AdminShell>
  );
}
