'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@letters/ui';
import { createClient } from '@/lib/supabase/client';

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await createClient().auth.signOut();
        } finally {
          router.replace('/login');
          router.refresh();
        }
      }}
    >
      {busy ? null : <LogOut size={15} aria-hidden />}
      {busy ? 'Signing out…' : 'Sign out'}
    </Button>
  );
}
