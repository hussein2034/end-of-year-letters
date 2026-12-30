'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await createClient().auth.signOut();
        } finally {
          router.replace('/login');
          router.refresh();
        }
      }}
      className="rounded-full border border-[#e0d2ae] bg-white px-4 py-1.5 text-sm font-medium disabled:opacity-60"
    >
      {busy ? 'Signing out…' : 'Sign out'}
    </button>
  );
}
