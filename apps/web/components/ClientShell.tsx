'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { recordVisit } from '@/lib/letters';

/**
 * App-wide client behaviours:
 * - legacy hash routes (#/l/<token>, #/write, …) redirect to real routes
 * - service worker registration (PWA + push)
 * - aggregate visit ping (record_visit RPC, ignored until it exists)
 */
export default function ClientShell() {
  const router = useRouter();

  useEffect(() => {
    function handleHash() {
      const hash = window.location.hash;
      if (!hash.startsWith('#/')) return;
      const path = hash.slice(1); // /l/token, /write, …
      const known = /^\/(l\/[^/?#]+|write|letters|inbox|business|profile|guide|birthdays|contact|login|signup|forgot|reset|u\/[^/?#]+)(\?.*)?$/;
      if (known.test(path)) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        router.replace(path);
      }
    }
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, [router]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
    void recordVisit(createClient());
  }, []);

  return null;
}
