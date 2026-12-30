import {
  AdminShell,
  EmptyState,
  ErrorNotice,
  SetupNotice,
  cardClass,
  tableClass,
  tdClass,
  thClass,
} from '@/components/AdminShell';
import { SETUP_MESSAGE, isSchemaMissing, requireAdminPage } from '@/lib/auth';

export const dynamic = 'force-dynamic';

interface LocationRow {
  country: string | null;
  region: string | null;
  city: string | null;
  visits: number;
  last_day: string | null;
}

/** Aggregate-only locations from the visits table (no IPs, no per-user rows). */
export default async function LocationsPage() {
  const ctx = await requireAdminPage('/locations');
  if (ctx.status === 'setup') {
    return (
      <AdminShell title="Locations">
        <SetupNotice message={ctx.message} />
      </AdminShell>
    );
  }

  let rows: LocationRow[] = [];
  let truncated = false;
  let loadError: string | null = null;

  // Preferred: admin_locations aggregate view (migration 202612300002).
  const view = await ctx.supabase
    .from('admin_locations')
    .select('country,region,city,visits,last_day')
    .order('visits', { ascending: false })
    .limit(200);

  if (!view.error) {
    rows = (view.data ?? []) as LocationRow[];
  } else {
    // Fallback on migration 001 alone: aggregate visits rows in-app (capped).
    const { data, error } = await ctx.supabase
      .from('visits')
      .select('day,country,region,city,count')
      .order('day', { ascending: false })
      .limit(10000);
    if (error) {
      loadError = isSchemaMissing(error) ? SETUP_MESSAGE : error.message;
    } else {
      const raw = (data ?? []) as { day: string; country: string | null; region: string | null; city: string | null; count: number }[];
      truncated = raw.length >= 10000;
      const byKey = new Map<string, LocationRow>();
      for (const r of raw) {
        const key = `${r.country ?? ''}|${r.region ?? ''}|${r.city ?? ''}`;
        const existing = byKey.get(key);
        if (existing) {
          existing.visits += Number(r.count ?? 0);
          if (!existing.last_day || r.day > existing.last_day) existing.last_day = r.day;
        } else {
          byKey.set(key, { country: r.country, region: r.region, city: r.city, visits: Number(r.count ?? 0), last_day: r.day });
        }
      }
      rows = [...byKey.values()].sort((a, b) => b.visits - a.visits).slice(0, 200);
    }
  }

  const total = rows.reduce((sum, r) => sum + Number(r.visits ?? 0), 0);

  return (
    <AdminShell title="Locations" email={ctx.email}>
      <p className="mb-4 text-sm text-neutral-600">
        Aggregate visit counts by place only — no IP addresses or per-user location rows are stored.
        {truncated ? ' Showing an aggregate of the most recent 10,000 visit rows; apply migration 202612300002 for the full aggregate view.' : ''}
      </p>
      {loadError ? (
        loadError === SETUP_MESSAGE ? (
          <SetupNotice message={loadError} />
        ) : (
          <ErrorNotice message={loadError} />
        )
      ) : rows.length === 0 ? (
        <EmptyState message="No visits recorded yet." />
      ) : (
        <>
          <p className="mb-2 text-sm text-neutral-600">
            {total.toLocaleString()} visits across {rows.length} location{rows.length === 1 ? '' : 's'} shown
          </p>
          <div className={cardClass}>
            <table className={tableClass}>
              <thead>
                <tr className="border-b">
                  <th className={thClass}>Country</th>
                  <th className={thClass}>Region</th>
                  <th className={thClass}>City</th>
                  <th className={thClass}>Visits</th>
                  <th className={thClass}>Share</th>
                  <th className={thClass}>Last day</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.country}-${r.region}-${r.city}-${i}`} className="border-b last:border-0">
                    <td className={tdClass}>{r.country ?? 'Unknown'}</td>
                    <td className={tdClass}>{r.region ?? '—'}</td>
                    <td className={tdClass}>{r.city ?? '—'}</td>
                    <td className={tdClass}>{Number(r.visits).toLocaleString()}</td>
                    <td className={tdClass}>{total > 0 ? `${((Number(r.visits) / total) * 100).toFixed(1)}%` : '—'}</td>
                    <td className={tdClass}>{r.last_day ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AdminShell>
  );
}
