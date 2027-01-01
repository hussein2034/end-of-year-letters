'use client';

import { useEffect, useState } from 'react';
import { Notice } from '@letters/ui';
import { isPreviewSampleMode } from '@/lib/sample-data';

/**
 * Visible label whenever the admin preview is showing sample data, so
 * invented preview rows can never be mistaken for real accounts/letters.
 * Renders nothing outside preview sample mode (production included).
 */
export function SampleBanner() {
  const [sample, setSample] = useState(false);
  useEffect(() => {
    setSample(isPreviewSampleMode());
  }, []);
  if (!sample) return null;
  return (
    <Notice kind="info" title="Preview sample data" className="admin-notice-info mb-6 rounded-[16px]">
      <p>
        This revamp preview shows invented sample accounts, letters, reports and visits only
        (@example.com). No actual user data is loaded, and actions here change nothing in
        Supabase — they reset on reload.
      </p>
    </Notice>
  );
}
