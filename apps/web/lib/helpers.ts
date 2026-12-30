/** True when an error means the revamp schema/RPCs have not been applied yet. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isSetupError(e: any): boolean {
  if (!e) return false;
  const msg = `${e.message || ''} ${e.details || ''} ${e.hint || ''}`.toLowerCase();
  const code = String(e.code || '');
  return (
    code === '42P01' || // undefined_table
    code === '42883' || // undefined_function
    code === 'PGRST202' || // rpc not found in schema cache
    code === 'PGRST205' || // table not found in schema cache
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the function')
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function friendlyError(e: any, fallback = 'Something went wrong. Please try again.'): string {
  if (!e) return fallback;
  if (isSetupError(e)) {
    return 'The new Letters database is not set up yet (schema/RPC migration pending). This feature will work once it is applied — nothing you typed was lost.';
  }
  const msg = String(e.message || e);
  if (/invalid login credentials/i.test(msg)) return 'Email or password is incorrect.';
  if (/email not confirmed/i.test(msg)) return 'Please confirm your email first — check your inbox for the confirmation link.';
  if (/user already registered/i.test(msg)) return 'An account with this email already exists. Try logging in.';
  if (/password should be at least/i.test(msg)) return 'Password is too short. Use at least 8 characters.';
  if (/duplicate key|unique constraint/i.test(msg)) return 'That already exists — the username may be taken, or this letter was already sent to that person.';
  if (/row-level security|permission denied|violates row-level/i.test(msg)) {
    return 'The database refused this action (permissions/RLS). It may need the pending RPC migration, or this item is not yours to change.';
  }
  if (/bucket not found/i.test(msg)) return 'Photo storage bucket "letter-photos" has not been created yet.';
  if (/failed to fetch|network/i.test(msg)) return 'Network problem — check your connection and try again.';
  return msg || fallback;
}

export const USERNAME_RE = /^[a-z0-9][a-z0-9._]{2,23}$/;

export function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  });
}

export function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** URL-safe random token for letter links. Only its SHA-256 hash is stored. */
export function generateToken(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  let bin = '';
  arr.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function letterUrl(token: string): string {
  const base = process.env.NEXT_PUBLIC_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base.replace(/\/$/, '')}/l/${token}`;
}

export function safeNext(next: string | null | undefined, fallback = '/letters'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return fallback;
  return next;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
