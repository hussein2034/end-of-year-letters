'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { ensureProfile, getUser } from '@/lib/letters';
import type { Profile } from '@/lib/types';

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface AuthState {
  loading: boolean;
  user: any | null;
  profile: Profile | null;
  setupPending: boolean;
  reload: () => Promise<void>;
}

/** Loads session user + profile row. With requireAuth, bounces to /login. */
export function useAuth(requireAuth = false): AuthState {
  const router = useRouter();
  const pathname = usePathname();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [setupPending, setSetupPending] = useState(false);

  async function load() {
    const sb = createClient();
    const u = await getUser(sb);
    setUser(u);
    if (!u) {
      setProfile(null);
      setLoading(false);
      if (requireAuth) {
        router.replace(`/login?next=${encodeURIComponent(pathname || '/letters')}`);
      }
      return;
    }
    const res = await ensureProfile(sb, u);
    setProfile(res.profile);
    setSetupPending(res.setupPending);
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cancelled) await load();
    })();
    const sb = createClient();
    const { data: sub } = sb.auth.onAuthStateChange(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
      sub?.subscription?.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requireAuth]);

  return { loading, user, profile, setupPending, reload: load };
}
