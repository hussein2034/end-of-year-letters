import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Workers/OpenNext builds only — scripts/pages-build.mjs moves this file
 * aside for the Cloudflare Pages static export, which has no middleware.
 * Refreshes the Supabase session and bounces signed-out visitors to /login.
 * This is only a first gate: every page re-verifies the user_roles admin
 * row (lib/auth.ts) and Postgres RLS is the actual data boundary.
 */
export async function middleware(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.next({ request: req }); // pages render setup notice

  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (cookiesToSet: { name: string; value: string; options: CookieOptions }[]) => {
        cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        cookiesToSet.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isLogin = req.nextUrl.pathname === '/login';
  if (!user && !isLogin) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    loginUrl.searchParams.set('next', req.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }
  if (user && isLogin) {
    const next = req.nextUrl.searchParams.get('next');
    const dest = req.nextUrl.clone();
    dest.pathname = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
    dest.search = '';
    return NextResponse.redirect(dest);
  }
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
