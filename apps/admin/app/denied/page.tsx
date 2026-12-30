import { LogoutButton } from '@/components/LogoutButton';
import { getAdminContext } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function DeniedPage() {
  const ctx = await getAdminContext();
  const email = ctx.status === 'denied' || ctx.status === 'ok' ? ctx.email : null;
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-12">
      <div className="rounded-2xl bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold">Admin access denied</h1>
        <p className="mt-2 text-sm leading-6 text-neutral-700">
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
        <div className="mt-5">
          <LogoutButton />
        </div>
      </div>
    </main>
  );
}
