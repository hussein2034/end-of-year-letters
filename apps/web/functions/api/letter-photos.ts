// POST /api/letter-photos — Pages Function port of app/api/letter-photos/route.ts.
//
// Mint signed URLs for a recipient's memory-book photos. Recipients
// deliberately have no storage policy (migration 002), and open_letter
// returns storage paths only. This re-verifies token+name through the
// open_letter RPC, then — only if SUPABASE_SECRET_KEY is set in the Pages
// environment — signs each in-window photo path with the secret key.
// Without the secret it returns an honest empty result; the letter text
// still opens, photos show as unavailable.
import { createClient } from '@supabase/supabase-js';
import { json, type PagesContext } from '../_lib/context';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  let body: { token?: string; name?: string };
  try {
    body = (await request.json()) as { token?: string; name?: string };
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }
  const token = String(body.token || '');
  const name = String(body.name || '');
  if (!token || !name) {
    return json({ error: 'token and name are required.' }, 400);
  }

  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const publishable = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishable) {
    return json({ urls: {}, notice: 'Supabase is not configured on the server.' });
  }

  // Verify possession + recipient name exactly as the recipient page did.
  const anon = createClient(url, publishable, { auth: { persistSession: false } });
  const { data, error } = await anon.rpc('open_letter', { p_token: token, p_name: name });
  if (error || !data?.ok) {
    return json({ error: 'Letter could not be verified.' }, 403);
  }

  const photos: { id: string; storage_path: string | null; erased?: boolean }[] =
    Array.isArray(data.photos) ? data.photos : [];
  const signable = photos.filter((p) => p.storage_path && !p.erased);
  if (!signable.length) return json({ urls: {} });

  const secret = env.SUPABASE_SECRET_KEY;
  if (!secret) {
    return json({
      urls: {},
      notice:
        'Photo signing is not configured on the server yet (SUPABASE_SECRET_KEY missing), so memory-book photos cannot be displayed to recipients.',
    });
  }

  const admin = createClient(url, secret, { auth: { persistSession: false } });
  const urls: Record<string, string> = {};
  await Promise.all(
    signable.map(async (p) => {
      const { data: signed } = await admin.storage
        .from('letter-photos')
        .createSignedUrl(p.storage_path as string, 60 * 60);
      if (signed?.signedUrl) urls[p.id] = signed.signedUrl;
    }),
  );
  return json({ urls });
}
