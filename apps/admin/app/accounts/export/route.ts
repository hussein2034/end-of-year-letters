import { NextResponse, type NextRequest } from 'next/server';
import { getAdminContext } from '@/lib/auth';
import { csvCell, sanitizeSearch } from '@/lib/pagination';

export const dynamic = 'force-dynamic';

const BATCH = 1000;
const MAX_ROWS = 50000; // hard cap so a runaway export cannot stream forever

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

/** CSV export of accounts (admin-only, re-verified server-side). No letter content. */
export async function GET(req: NextRequest) {
  const ctx = await getAdminContext();
  if (ctx.status === 'unauthenticated') return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  if (ctx.status === 'denied') return NextResponse.json({ error: 'admin role required' }, { status: 403 });
  if (ctx.status === 'setup') return NextResponse.json({ error: ctx.message }, { status: 503 });

  const q = sanitizeSearch(req.nextUrl.searchParams.get('q') ?? undefined);
  const lines = ['id,email,display_name,username,created_at,last_active_at,letters_total,letters_published,letters_opened'];

  for (let from = 0; from < MAX_ROWS; from += BATCH) {
    let query = ctx.supabase
      .from('admin_account_summary')
      .select('id,email,display_name,username,created_at,last_active_at,letters_total,letters_published,letters_opened')
      .order('created_at', { ascending: false })
      .range(from, from + BATCH - 1);
    if (q) query = query.or(`email.ilike.%${q}%,display_name.ilike.%${q}%,username.ilike.%${q}%`);

    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const rows = (data ?? []) as AccountRow[];
    for (const a of rows) {
      lines.push(
        [a.id, a.email, a.display_name, a.username, a.created_at, a.last_active_at, a.letters_total, a.letters_published, a.letters_opened]
          .map(csvCell)
          .join(','),
      );
    }
    if (rows.length < BATCH) break;
  }

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(lines.join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="letters-accounts-${stamp}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
