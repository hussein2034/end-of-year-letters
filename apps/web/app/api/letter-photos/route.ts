import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * Mint signed URLs for a recipient's memory-book photos.
 *
 * Recipients deliberately have no storage policy (migration 002), and
 * open_letter returns storage paths only. This route re-verifies token+name
 * through the open_letter RPC, then — only if SUPABASE_SECRET_KEY is set in
 * the server environment — signs each in-window photo path with the secret
 * key. Without the secret it returns an honest empty result; the letter text
 * still opens, photos show as unavailable.
 */
export async function POST(req: NextRequest) {
  let body: { token?: string; name?: string };
  try {
    body = (await req.json()) as { token?: string; name?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  const token = String(body.token || '');
  const name = String(body.name || '');
  if (!token || !name) {
    return NextResponse.json({ error: 'token and name are required.' }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishable) {
    return NextResponse.json({ urls: {}, notice: 'Supabase is not configured on the server.' });
  }

  // Verify possession + recipient name exactly as the recipient page did.
  const anon = createClient(url, publishable, { auth: { persistSession: false } });
  const { data, error } = await anon.rpc('open_letter', { p_token: token, p_name: name });
  if (error || !data?.ok) {
    return NextResponse.json({ error: 'Letter could not be verified.' }, { status: 403 });
  }

  const photos: { id: string; storage_path: string | null; erased?: boolean }[] =
    Array.isArray(data.photos) ? data.photos : [];
  const signable = photos.filter((p) => p.storage_path && !p.erased);
  if (!signable.length) return NextResponse.json({ urls: {} });

  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) {
    return NextResponse.json({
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
  return NextResponse.json({ urls });
}
