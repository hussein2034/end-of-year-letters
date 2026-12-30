// GET /auth/callback — Pages Function port of app/auth/callback/route.ts.
// Handles Supabase email-confirmation / password-reset PKCE code exchange:
// exchanges ?code for a session (setting the auth cookies on the redirect
// response) and sends the user to ?next (same-origin paths only).
// Note: hash-fragment tokens (#access_token=…) never reach the server; the
// reset page handles those client-side, same as the Next route.
import { supabaseFromRequest } from '../_lib/supabase';
import { safeNext, type PagesContext } from '../_lib/context';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = safeNext(searchParams.get('next'), '/letters');
  if (code) {
    try {
      const { client, applyCookies } = supabaseFromRequest(env, request);
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (!error) {
        return new Response(null, {
          status: 302,
          headers: applyCookies(new Headers({ location: `${origin}${next}` })),
        });
      }
    } catch {
      /* fall through to login with error */
    }
  }
  return new Response(null, {
    status: 302,
    headers: {
      location: `${origin}/login?error=${encodeURIComponent('That sign-in link is invalid or has expired. Please log in or request a new one.')}`,
    },
  });
}
