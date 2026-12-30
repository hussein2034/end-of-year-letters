import { ShieldAlert } from 'lucide-react';
import { Card, Notice } from '@letters/ui';
import { LogoutButton } from '@/components/LogoutButton';
import { getAdminContext } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function DeniedPage() {
  const ctx = await getAdminContext();
  const email = ctx.status === 'denied' || ctx.status === 'ok' ? ctx.email : null;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-burgundy">End-of-Year Letters</p>
      <h1 className="mt-1 font-serif text-4xl font-bold text-burgundy-dark">Admin access denied</h1>
      <Card padding="lg" className="mt-6">
        <Notice kind="warn" title="No admin role on this account">
          <p className="leading-6">
            {email ? (
              <>
                You are signed in as <strong>{email}</strong>, but this account has no{' '}
              </>
            ) : (
              <>This account has no </>
            )}
            <code>admin</code> row in <code>user_roles</code>. An existing admin (or the Supabase SQL editor) must grant
            it; the admin app cannot grant itself access.
          </p>
        </Notice>
        <div className="mt-5 flex items-center gap-3">
          <ShieldAlert size={18} className="shrink-0 text-gold" aria-hidden />
          <p className="mr-auto text-sm text-stone-600">Sign out to try a different account.</p>
          <LogoutButton />
        </div>
      </Card>
    </main>
  );
}
