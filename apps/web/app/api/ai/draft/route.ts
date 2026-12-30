import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { TONES } from '@/lib/constants';
import { inspectEnv } from '@/lib/server/env-core.mjs';

/**
 * AI letter drafting.
 * - With GEMINI_API_KEY (server-only env): calls Gemini, blends 1–4 tones.
 * - Without it (or if Gemini fails): returns an honest local template draft
 *   with source:"template" and a notice — never fakes an AI result.
 */

interface DraftBody {
  recipient?: string;
  context?: string;
  tones?: string[];
  existing?: string;
}

function templateDraft(recipient: string, context: string, tones: string[]): string {
  const name = recipient.trim() || 'friend';
  const toneLine = tones.length
    ? `I wanted this to feel ${tones.map((t) => t.toLowerCase()).join(', ')} — because that is honestly how I feel writing it.`
    : 'I have been meaning to write this for a while.';
  const contextLine = context.trim()
    ? `\n\n${context.trim().replace(/\s+/g, ' ')}`
    : '\n\nThinking back over this year, you are one of the people who made it what it was, and I did not want it to end without saying so properly.';
  return (
    `Dear ${name},\n\n${toneLine}${contextLine}\n\n` +
    'Thank you for being part of my year. Whatever the next one brings, I hope it brings you good health, real rest, and more of the moments that remind you why it is all worth it.\n\n' +
    'With appreciation,\n[Your name]'
  );
}

// Best-effort per-user rate limit (per Worker instance; resets on redeploy).
// Protects Gemini quota from a single account looping the endpoint.
const hits = new Map<string, number[]>();
function rateLimited(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(userId, recent);
  return recent.length > 10;
}

export async function POST(req: NextRequest) {
  let body: DraftBody;
  try {
    body = (await req.json()) as DraftBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const recipient = String(body.recipient || '').slice(0, 80);
  const context = String(body.context || '').slice(0, 2000);
  const existing = String(body.existing || '').slice(0, 4000);
  const tones = (Array.isArray(body.tones) ? body.tones : [])
    .filter((t): t is string => typeof t === 'string' && TONES.includes(t))
    .slice(0, 4);
  if (tones.length === 0) {
    return NextResponse.json({ error: 'Pick at least one tone (up to four).' }, { status: 400 });
  }

  // Require a signed-in user when Supabase auth is configured, to keep the
  // Gemini quota from being drained anonymously.
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    try {
      const sb = await createClient();
      const {
        data: { user },
      } = await sb.auth.getUser();
      if (!user) {
        return NextResponse.json({ error: 'Please log in to use AI drafting.' }, { status: 401 });
      }
      if (rateLimited(user.id)) {
        return NextResponse.json(
          { error: 'Too many AI drafts in a minute. Wait a moment and try again.' },
          { status: 429 },
        );
      }
    } catch {
      return NextResponse.json({ error: 'Could not verify your session. Please log in again.' }, { status: 401 });
    }
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const envProblems = inspectEnv(process.env as Record<string, string | undefined>).problems
    .filter((p) => p.startsWith('GEMINI_MODEL'));
  if (!apiKey || envProblems.length) {
    return NextResponse.json({
      draft: templateDraft(recipient, context, tones),
      source: 'template',
      notice:
        'AI drafting is not configured correctly on the server yet, so this is a local template in your chosen tones. Edit it freely.',
    });
  }

  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const prompt = [
    'Write a personal letter for the "Letters" app (sealed digital letters people send, often at year end).',
    `Recipient name: ${recipient || '(not given — use a warm generic greeting)'}`,
    `Blend these tones: ${tones.join(', ')}.`,
    context ? `What the sender wants to say / occasion: ${context}` : 'Occasion: a heartfelt end-of-year letter.',
    existing ? `The sender already wrote this — improve/complete it, keeping their voice:\n${existing}` : '',
    'Rules: 150–280 words. Start with "Dear <name>,". End with a sign-off line but no invented sender name — use "[Your name]". No subject line, no markdown, no placeholders other than [Your name]. Sound human, specific, never generic-AI.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.85, maxOutputTokens: 900 },
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    if (!res.ok) throw new Error(`Gemini responded ${res.status}`);
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
    if (!text) throw new Error('Gemini returned an empty draft');
    return NextResponse.json({ draft: text, source: 'gemini' });
  } catch {
    return NextResponse.json({
      draft: templateDraft(recipient, context, tones),
      source: 'template',
      notice: 'The AI service could not be reached, so this is a local template in your chosen tones instead. Edit it freely, or try again.',
    });
  }
}
