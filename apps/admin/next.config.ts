import type { NextConfig } from 'next';

// Cloudflare Pages serves a static export (revamp.letters-admin.pages.dev).
// Admin pages are client components guarded by lib/auth.ts + Postgres RLS,
// so no server is needed. Workers/OpenNext build leaves PAGES_EXPORT unset
// and keeps SSR + middleware.
const pages = process.env.PAGES_EXPORT === '1';
const config: NextConfig = {
  // @letters/ui ships TSX source from the workspace; let Next compile it.
  transpilePackages: ['@letters/ui'],
  ...(pages ? { output: 'export' as const, images: { unoptimized: true }, trailingSlash: true } : {}),
};

export default config;
