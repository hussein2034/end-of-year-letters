import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const PROTECTED = ['/write', '/letters', '/inbox', '/profile', '/business'];

/**
 * Refreshes the Supabase session cookie and guards signed-in routes.
 * Never throws: if Supabase env/network is unavailable (schema not applied
 * yet), pages render and show a setup notice instead of crashing.
 */
export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return res;

  try {
    const sb = createServerClient(url, key, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setAll: (xs: any[]) =>
          xs.forEach(({ name, value, options }) => res.cookies.set(name, value, options)),
      },
    });
    const {
      data: { user },
    } = await sb.auth.getUser();

    const path = req.nextUrl.pathname;
    if (!user && PROTECTED.some((p) => path === p || path.startsWith(`${p}/`))) {
      const login = new URL('/login', req.url);
      login.searchParams.set('next', path + req.nextUrl.search);
      const redirect = NextResponse.redirect(login);
      res.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      return redirect;
    }
  } catch {
    /* fall through with plain response */
  }
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icons/).*)'],
};
