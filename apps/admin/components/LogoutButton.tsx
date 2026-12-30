'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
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
      <span className="inline-flex items-center rounded-full border border-gold-bright/50 px-3 py-1.5 text-xs font-semibold text-gold-soft">
        Sample preview
      </span>
    );
  }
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
