'use client';

import { useEffect, useState } from 'react';
import { Notice } from '@letters/ui';
import {
  AdminShell,
  EmptyState,
  ErrorNotice,
  SetupNotice,
  TableWrap,
  tableClass,
  tdClass,
  thClass,
} from '@/components/AdminShell';
import { AdminSkeleton } from '@/components/AdminSkeleton';
import { SETUP_MESSAGE, isSchemaMissing, useAdminGuard } from '@/lib/auth';

interface LocationRow {
  country: string | null;
  region: string | null;
  city: string | null;
  visits: number;
  last_day: string | null;
}

interface LocationsData {
  rows: LocationRow[];
  truncated: boolean;
  loadError: string | null;
}

/** Aggregate-only locations from the visits table (no IPs, no per-user rows). */
export default function LocationsPage() {
  const ctx = useAdminGuard('/locations');
  const [data, setData] = useState<LocationsData | null>(null);

  useEffect(() => {
    if (ctx.status !== 'ok') return;
    const { supabase } = ctx;
    let cancelled = false;

    (async () => {
      let rows: LocationRow[] = [];
      let truncated = false;
      let loadError: string | null = null;

      // Preferred: admin_locations aggregate view (migration 202612300002,
      // security_invoker; visits_admin_read RLS restricts it to admins).
      const view = await supabase
        .from('admin_locations')
        .select('country,region,city,visits,last_day')
        .order('visits', { ascending: false })
        .limit(200);

      if (!view.error) {
        rows = (view.data ?? []) as LocationRow[];
      } else {
        // Fallback on migration 001 alone: aggregate visits rows in-app (capped).
        const { data: rawData, error } = await supabase
          .from('visits')
          .select('day,country,region,city,count')
          .order('day', { ascending: false })
          .limit(10000);
        if (error) {
          loadError = isSchemaMissing(error) ? SETUP_MESSAGE : error.message;
        } else {
          const raw = (rawData ?? []) as { day: string; country: string | null; region: string | null; city: string | null; count: number }[];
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

      if (!cancelled) setData({ rows, truncated, loadError });
    })().catch((err: unknown) => {
      if (!cancelled) {
        setData({ rows: [], truncated: false, loadError: err instanceof Error ? err.message : 'Could not load locations.' });
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.status]);

  if (ctx.status === 'loading' || (ctx.status === 'ok' && !data)) return <AdminSkeleton variant="table" />;
  if (ctx.status === 'setup') {
    return (
      <AdminShell title="Locations">
        <SetupNotice message={ctx.message} />
      </AdminShell>
    );
  }
  const { rows, truncated, loadError } = data as LocationsData;
  const total = rows.reduce((sum, r) => sum + Number(r.visits ?? 0), 0);

  return (
    <AdminShell title="Locations" email={ctx.email}>
      <Notice kind="info" className="admin-notice-info mb-5 rounded-[20px]">
        Aggregate visit counts by place only — no IP addresses or per-user location rows are stored.
        {truncated ? ' Showing an aggregate of the most recent 10,000 visit rows; apply migration 202612300002 for the full aggregate view.' : ''}
      </Notice>
      {loadError ? (
        loadError === SETUP_MESSAGE ? (
          <SetupNotice message={loadError} />
        ) : (
          <ErrorNotice message={loadError} />
        )
      ) : rows.length === 0 ? (
        <EmptyState title="No visits yet" message="No visits recorded yet. Locations will appear once people start opening letters." />
      ) : (
        <>
          <p className="mb-2.5 text-sm text-ink-soft">
            <strong className="font-serif text-base text-burgundy-dark">{total.toLocaleString()}</strong> visits across{' '}
            {rows.length} location{rows.length === 1 ? '' : 's'} shown
          </p>
          <TableWrap label="Visit locations">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>Country</th>
                  <th scope="col" className={thClass}>Region</th>
                  <th scope="col" className={thClass}>City</th>
                  <th scope="col" className={`${thClass} text-right`}>Visits</th>
                  <th scope="col" className={thClass}>Share</th>
                  <th scope="col" className={thClass}>Last day</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const share = total > 0 ? (Number(r.visits) / total) * 100 : 0;
                  return (
                    <tr key={`${r.country}-${r.region}-${r.city}-${i}`}>
                      <td className={`${tdClass} font-semibold text-burgundy-dark`}>{r.country ?? 'Unknown'}</td>
                      <td className={tdClass}>{r.region ?? '—'}</td>
                      <td className={tdClass}>{r.city ?? '—'}</td>
                      <td className={`${tdClass} text-right tabular-nums`}>{Number(r.visits).toLocaleString()}</td>
                      <td className={tdClass}>
                        {total > 0 ? (
                          <span className="flex min-w-32 items-center gap-2">
                            <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-burgundy/10 shadow-[inset_0_1px_2px_rgba(74,12,28,0.15)]">
                              <span
                                className="block h-full rounded-full bg-[linear-gradient(90deg,#c69c4a,#8a2a44)]"
                                style={{ width: `${Math.max(share, 1.5)}%` }}
                              />
                            </span>
                            <span className="tabular-nums text-ink-soft">{share.toFixed(1)}%</span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{r.last_day ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </>
      )}
    </AdminShell>
  );
}
