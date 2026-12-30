'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@letters/ui';
import { createClient } from '@/lib/supabase/client';

/** Pill sign-out; `dark` is the translucent-cream variant for the burgundy
 *  sidebar/top bar, the default is the glass pill on the cream ground. */
export function LogoutButton({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={busy}
      className={tone === 'dark' ? 'admin-btn-dark' : undefined}
      onClick={async () => {
        setBusy(true);
        try {
          await createClient().auth.signOut();
        } finally {
          router.replace('/login');
        }
      }}
    >
      {busy ? null : <LogOut size={15} aria-hidden />}
      {busy ? 'Signing out…' : 'Sign out'}
    </Button>
  );
}
