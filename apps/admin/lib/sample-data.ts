'use client';

/**
 * Preview-only sample data for the admin app.
 *
 * Hussein directed (2026-12-30): use preview/sample data instead of actual
 * user data on the revamp preview. Nothing here is a real person: every
 * name is invented and every email is @example.com. No legacy export, no
 * letters_store rows and no production data are read or copied.
 *
 * Sample mode is gated to non-production preview hostnames
 * (revamp.letters-admin.pages.dev and per-deployment
 * <hash>.letters-admin.pages.dev), localhost, or an explicit
 * NEXT_PUBLIC_PREVIEW_SAMPLE_DATA=1 build flag for preview environments.
 * The production hostname letters-admin.pages.dev and any custom domain
 * never enter sample mode from the hostname rule, so the real guard
 * (auth.getUser() + user_roles admin + RLS) still applies there.
 * Mutations (e.g. resolving a sample report) only touch this in-memory
 * copy and reset on reload; nothing is written to Supabase.
 */

export const SAMPLE_ADMIN_EMAIL = 'preview-admin@example.com';
export const SAMPLE_ADMIN_ID = '00000000-0000-4000-8000-000000000001';

export function isPreviewSampleMode(hostname?: string): boolean {
  if (process.env.NEXT_PUBLIC_PREVIEW_SAMPLE_DATA === '1') return true;
  const host =
    hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '');
  if (!host) return false;
  if (host === 'localhost' || host === '127.0.0.1') return true;
  // Preview deployments only: revamp.* and <hash>.* under the Pages project.
  // The bare production host letters-admin.pages.dev is excluded.
  return host.endsWith('.letters-admin.pages.dev');
}

type Row = Record<string, unknown>;

const account = (
  n: number,
  displayName: string,
  username: string,
  joined: string,
  lastActive: string,
  total: number,
  published: number,
  opened: number,
): Row => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  email: `${username}@example.com`,
  display_name: displayName,
  username,
  created_at: joined,
  last_active_at: lastActive,
  letters_total: total,
  letters_published: published,
  letters_opened: opened,
});

const SAMPLE_ACCOUNTS: Row[] = [
  account(11, 'Ada Sample', 'ada.sample', '2026-12-29T09:14:00Z', '2026-12-30T07:42:00Z', 4, 3, 2),
  account(12, 'Bola Example', 'bola.example', '2026-12-29T08:02:00Z', '2026-12-30T06:18:00Z', 2, 2, 1),
  account(13, 'Chidi Preview', 'chidi.preview', '2026-12-28T19:45:00Z', '2026-12-29T21:03:00Z', 5, 4, 3),
  account(14, 'Dara Demo', 'dara.demo', '2026-12-28T15:30:00Z', '2026-12-30T08:11:00Z', 1, 1, 0),
  account(15, 'Efe Fictional', 'efe.fictional', '2026-12-28T11:12:00Z', '2026-12-28T20:54:00Z', 3, 2, 2),
  account(16, 'Funmi Placeholder', 'funmi.placeholder', '2026-12-27T22:08:00Z', '2026-12-29T12:37:00Z', 6, 5, 4),
  account(17, 'Gbenga Mock', 'gbenga.mock', '2026-12-27T17:26:00Z', '2026-12-27T18:01:00Z', 0, 0, 0),
  account(18, 'Halima Test', 'halima.test', '2026-12-27T13:49:00Z', '2026-12-30T05:26:00Z', 2, 1, 1),
  account(19, 'Ibrahim Sample', 'ibrahim.sample', '2026-12-27T09:33:00Z', '2026-12-29T09:59:00Z', 3, 3, 1),
  account(20, 'Joke Example', 'joke.example', '2026-12-26T20:17:00Z', '2026-12-28T14:44:00Z', 1, 0, 0),
  account(21, 'Kola Preview', 'kola.preview', '2026-12-26T16:05:00Z', '2026-12-30T08:48:00Z', 7, 6, 5),
  account(22, 'Lara Demo', 'lara.demo', '2026-12-26T10:58:00Z', '2026-12-27T07:15:00Z', 2, 2, 2),
];

const letter = (
  n: number,
  owner: number,
  recipient: string,
  status: string,
  style: string,
  created: string,
  opened: string | null,
  business = false,
): Row => ({
  id: `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  legacy_id: null,
  owner_id: SAMPLE_ACCOUNTS[owner].id,
  recipient_name: recipient,
  opening_style: style,
  status,
  is_business: business,
  template_key: business ? 'thank-you' : null,
  opened_at: opened,
  created_at: created,
  updated_at: created,
});

const SAMPLE_LETTERS: Row[] = [
  letter(1, 0, 'Mum (sample)', 'published', 'wax', '2026-12-30T07:40:00Z', '2026-12-30T08:02:00Z'),
  letter(2, 10, 'Team (sample)', 'published', 'modern', '2026-12-30T06:55:00Z', null, true),
  letter(3, 3, 'Best friend (sample)', 'draft', 'trifold', '2026-12-30T06:12:00Z', null),
  letter(4, 1, 'Dad (sample)', 'published', 'scroll', '2026-12-29T21:18:00Z', '2026-12-29T22:04:00Z'),
  letter(5, 2, 'Sister (sample)', 'published', 'wax', '2026-12-29T19:03:00Z', '2026-12-29T20:41:00Z'),
  letter(6, 5, 'Mentor (sample)', 'published', 'modern', '2026-12-29T15:27:00Z', null),
  letter(7, 7, 'Partner (sample)', 'published', 'wax', '2026-12-29T11:46:00Z', '2026-12-29T12:20:00Z'),
  letter(8, 8, 'Old friend (sample)', 'revoked', 'trifold', '2026-12-29T09:58:00Z', null),
  letter(9, 4, 'Grandma (sample)', 'published', 'scroll', '2026-12-28T20:52:00Z', '2026-12-28T21:30:00Z'),
  letter(10, 10, 'Clients (sample)', 'published', 'modern', '2026-12-28T17:14:00Z', '2026-12-28T18:03:00Z', true),
  letter(11, 0, 'Brother (sample)', 'draft', 'wax', '2026-12-28T13:09:00Z', null),
  letter(12, 11, 'Teacher (sample)', 'published', 'trifold', '2026-12-28T10:31:00Z', '2026-12-28T11:12:00Z'),
  letter(13, 2, 'Cousin (sample)', 'archived', 'scroll', '2026-12-27T22:47:00Z', '2026-12-27T23:05:00Z'),
  letter(14, 5, 'Neighbour (sample)', 'published', 'wax', '2026-12-27T18:22:00Z', null),
  letter(15, 9, 'Future self (sample)', 'draft', 'modern', '2026-12-27T14:16:00Z', null),
  letter(16, 10, 'Staff (sample)', 'published', 'modern', '2026-12-27T09:04:00Z', '2026-12-27T10:38:00Z', true),
];

const SAMPLE_REPORTS: Row[] = [
  {
    id: '20000000-0000-4000-8000-000000000001',
    letter_id: SAMPLE_LETTERS[7].id,
    legacy_id: null,
    reason: 'Sample report: recipient says this letter was not meant for them.',
    status: 'open',
    created_at: '2026-12-30T05:12:00Z',
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    letter_id: SAMPLE_LETTERS[5].id,
    legacy_id: null,
    reason: 'Sample report: check the opening style renders correctly.',
    status: 'open',
    created_at: '2026-12-29T16:40:00Z',
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    letter_id: SAMPLE_LETTERS[12].id,
    legacy_id: null,
    reason: 'Sample report: already reviewed in preview.',
    status: 'resolved',
    created_at: '2026-12-28T12:05:00Z',
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    letter_id: null,
    legacy_id: 'sample-legacy-004',
    reason: 'Sample report: duplicate, dismissed in preview.',
    status: 'dismissed',
    created_at: '2026-12-27T08:19:00Z',
  },
];

const SAMPLE_LOCATIONS: Row[] = [
  { country: 'Nigeria (sample)', region: 'Kwara', city: 'Ilorin', visits: 412, last_day: '2026-12-30' },
  { country: 'Nigeria (sample)', region: 'Lagos', city: 'Lagos', visits: 358, last_day: '2026-12-30' },
  { country: 'Nigeria (sample)', region: 'FCT', city: 'Abuja', visits: 196, last_day: '2026-12-30' },
  { country: 'Ghana (sample)', region: 'Greater Accra', city: 'Accra', visits: 74, last_day: '2026-12-29' },
  { country: 'United Kingdom (sample)', region: 'England', city: 'London', visits: 51, last_day: '2026-12-29' },
  { country: 'Unknown (sample)', region: null, city: null, visits: 23, last_day: '2026-12-28' },
];

const SAMPLE_AUDIT: Row[] = [
  {
    id: '30000000-0000-4000-8000-000000000001',
    actor_id: SAMPLE_ADMIN_ID,
    action: 'report.resolved',
    target: '20000000-0000-4000-8000-000000000003',
    created_at: '2026-12-28T12:20:00Z',
  },
  {
    id: '30000000-0000-4000-8000-000000000002',
    actor_id: null,
    action: 'preview.sample_seeded',
    target: 'sample-data',
    created_at: '2026-12-30T08:00:00Z',
  },
  {
    id: '30000000-0000-4000-8000-000000000003',
    actor_id: SAMPLE_ADMIN_ID,
    action: 'accounts.exported',
    target: 'sample-csv',
    created_at: '2026-12-29T10:02:00Z',
  },
];

function overviewRow(): Row {
  return {
    users: SAMPLE_ACCOUNTS.length,
    letters: SAMPLE_LETTERS.length,
    letters_published: SAMPLE_LETTERS.filter((l) => l.status === 'published').length,
    letters_opened: SAMPLE_LETTERS.filter((l) => l.opened_at).length,
    reports_open: SAMPLE_REPORTS.filter((r) => r.status === 'open').length,
    reports_total: SAMPLE_REPORTS.length,
    visits: SAMPLE_LOCATIONS.reduce((sum, r) => sum + Number(r.visits ?? 0), 0),
  };
}

/** Mutable in-memory copy so preview actions (resolve/dismiss) reflect. */
const tables: Record<string, Row[]> = {
  admin_account_summary: SAMPLE_ACCOUNTS,
  profiles: [
    { id: SAMPLE_ADMIN_ID, email: SAMPLE_ADMIN_EMAIL, display_name: 'Preview Admin', username: 'preview.admin' },
    ...SAMPLE_ACCOUNTS,
  ],
  letters: SAMPLE_LETTERS,
  reports: SAMPLE_REPORTS,
  admin_locations: SAMPLE_LOCATIONS,
  visits: SAMPLE_LOCATIONS.map((r, i) => ({
    id: i + 1,
    day: r.last_day,
    country: r.country,
    region: r.region,
    city: r.city,
    count: r.visits,
  })),
  audit_logs: SAMPLE_AUDIT,
  user_roles: [{ user_id: SAMPLE_ADMIN_ID, role: 'admin' }],
};

interface QueryResult {
  data: Row[] | Row | null;
  count: number | null;
  error: null;
}

/**
 * Minimal thenable query builder covering exactly the chains the admin
 * pages use: select/eq/not/in/ilike/or/order/range/limit/maybeSingle and
 * update().eq().select(). It never touches the network or Supabase.
 */
class SampleQuery implements PromiseLike<QueryResult> {
  private rows: Row[];
  private head = false;
  private countExact = false;
  private rangeFrom: number | null = null;
  private rangeTo: number | null = null;
  private limitN: number | null = null;
  private updateValues: Row | null = null;
  private updated: Row[] | null = null;

  constructor(table: string) {
    this.rows =
      table === 'admin_overview_stats' ? [overviewRow()] : [...(tables[table] ?? [])];
  }

  select(_columns?: string, options?: { count?: string; head?: boolean }) {
    if (options?.head) this.head = true;
    if (options?.count === 'exact') this.countExact = true;
    return this;
  }

  update(values: Row) {
    this.updateValues = values;
    return this;
  }

  eq(column: string, value: unknown) {
    if (this.updateValues) {
      this.updated = this.rows.filter((r) => r[column] === value);
      for (const row of this.updated) Object.assign(row, this.updateValues);
      this.rows = this.updated;
    } else {
      this.rows = this.rows.filter((r) => r[column] === value);
    }
    return this;
  }

  not(column: string, _operator: string, value: unknown) {
    this.rows = this.rows.filter((r) => r[column] !== value && r[column] != null);
    return this;
  }

  in(column: string, values: unknown[]) {
    this.rows = this.rows.filter((r) => values.includes(r[column]));
    return this;
  }

  ilike(column: string, pattern: string) {
    const needle = pattern.replace(/%/g, '').toLowerCase();
    this.rows = this.rows.filter((r) =>
      String(r[column] ?? '').toLowerCase().includes(needle),
    );
    return this;
  }

  or(expression: string) {
    // e.g. "email.ilike.%ada%,display_name.ilike.%ada%,username.ilike.%ada%"
    const clauses = expression
      .split(',')
      .map((part) => part.match(/^([^.]+)\.ilike\.%(.*)%$/))
      .filter((m): m is RegExpMatchArray => Boolean(m));
    if (clauses.length > 0) {
      this.rows = this.rows.filter((r) =>
        clauses.some((m) =>
          String(r[m[1]] ?? '').toLowerCase().includes(m[2].toLowerCase()),
        ),
      );
    }
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    const dir = options?.ascending === false ? -1 : 1;
    this.rows = [...this.rows].sort((a, b) => {
      const av = a[column];
      const bv = b[column];
      if (av === bv) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      return (av < bv ? -1 : 1) * dir;
    });
    return this;
  }

  range(from: number, to: number) {
    this.rangeFrom = from;
    this.rangeTo = to;
    return this;
  }

  limit(n: number) {
    this.limitN = n;
    return this;
  }

  private result(): QueryResult {
    const count = this.countExact || this.head ? this.rows.length : null;
    let rows = this.rows;
    if (this.rangeFrom != null && this.rangeTo != null) {
      rows = rows.slice(this.rangeFrom, this.rangeTo + 1);
    }
    if (this.limitN != null) rows = rows.slice(0, this.limitN);
    return { data: this.head ? null : rows.map((r) => ({ ...r })), count, error: null };
  }

  async maybeSingle(): Promise<QueryResult> {
    const { data, count } = this.result();
    const rows = Array.isArray(data) ? data : [];
    return { data: rows[0] ?? null, count, error: null };
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.result()).then(onfulfilled, onrejected);
  }
}

/** Fake client with the same shape the admin pages consume. */
export function createSampleClient() {
  return {
    from: (table: string) => new SampleQuery(table),
    auth: {
      getUser: async () => ({
        data: { user: { id: SAMPLE_ADMIN_ID, email: SAMPLE_ADMIN_EMAIL } },
        error: null,
      }),
      signOut: async () => ({ error: null }),
    },
  };
}
