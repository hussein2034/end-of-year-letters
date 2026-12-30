'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { Notice } from '@letters/ui';
import { AdminCentered } from '@/components/AdminCentered';
import { AdminSkeleton } from '@/components/AdminSkeleton';
import { LogoutButton } from '@/components/LogoutButton';
import { checkAdmin } from '@/lib/auth';

export default function DeniedPage() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    checkAdmin()
      .then((ctx) => {
        if (cancelled) return;
        if (ctx.status === 'unauthenticated') {
          router.replace('/login');
          return;
        }
        setEmail(ctx.status === 'denied' || ctx.status === 'ok' ? ctx.email : null);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!ready) return <AdminSkeleton variant="centered" />;

  return (
    <AdminCentered title="Admin access denied">
        <Notice kind="warn" title="No admin role on this account" className="admin-notice-warn rounded-[20px]">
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
          <p className="mr-auto text-sm text-ink-soft">Sign out to try a different account.</p>
          <LogoutButton />
        </div>
    </AdminCentered>
  );
}
