'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@letters/ui';
import { createClient } from '@/lib/supabase/client';
import { isPreviewSampleMode } from '@/lib/sample-data';

/** Pill sign-out; `dark` is the translucent-cream variant for the burgundy
 *  sidebar/top bar, the default is the glass pill on the cream ground. */
export function LogoutButton({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [sample, setSample] = useState(false);
  useEffect(() => {
    setSample(isPreviewSampleMode());
  }, []);
  if (sample) {
    return (
      <span className="inline-flex items-center rounded-full border border-[#5a0f1e]/40 bg-white/50 px-5 py-2.5 text-sm font-bold text-[#5a0f1e] backdrop-blur">
        Sample preview
      </span>
    );
  }
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={busy}
      className={tone === 'dark' ? 'admin-btn-dark rounded-full px-5 py-2.5' : 'rounded-full border border-[#5a0f1e]/50 bg-white/50 px-5 py-2.5 font-bold text-[#5a0f1e] backdrop-blur hover:bg-white/80'}
      onClick={async () => {
        setBusy(true);
        try {
          await createClient().auth.signOut();
        } finally {
          router.replace('/login');
        }
      }}
    >
      {busy ? 'Signing out…' : 'Sign out'}
    </Button>
  );
}
