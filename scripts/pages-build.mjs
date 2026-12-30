// Cloudflare Pages build: static export. Server-only Next pieces cannot run
// in a static export, so they are moved aside for the export and restored
// afterwards (even on failure):
//   web:   app/api, app/auth, middleware.ts (Pages equivalents in
//          apps/web/functions/, ported incrementally)
//   admin: middleware.ts only. Admin pages are client components guarded by
//          lib/auth.ts (auth.getUser + user_roles admin row) and every query
//          is RLS-bound via the publishable key (is_admin() policies +
//          security_invoker admin views), so the export drops no guard that
//          protects data. See docs/CLOUDFLARE_PAGES.md.
import {execSync} from 'node:child_process';
import {existsSync, mkdirSync, renameSync, rmdirSync} from 'node:fs';
const app = process.argv[2] || 'web';
if (!['web', 'admin'].includes(app)) {
  console.error(`Unknown app "${app}" (expected web or admin)`);
  process.exit(2);
}
const root = new URL(`../apps/${app}/`, import.meta.url).pathname;
const candidates = app === 'admin' ? ['middleware.ts'] : ['app/api', 'app/auth', 'middleware.ts'];
const aside = candidates.filter(p => existsSync(root + p));
mkdirSync(root + '.pages-aside', {recursive: true});
for (const p of aside) {
  const dest = root + '.pages-aside/' + p.replaceAll('/', '__');
  if (existsSync(dest)) {
    console.error(`Refusing to build: ${dest} already exists (leftover from an interrupted build). Restore it to apps/${app}/${p} first.`);
    process.exit(2);
  }
  renameSync(root + p, dest);
}
try {
  execSync('./node_modules/.bin/next build', {cwd: root, stdio: 'inherit', env: {...process.env, PAGES_EXPORT: '1'}});
} finally {
  for (const p of aside.reverse()) renameSync(root + '.pages-aside/' + p.replaceAll('/', '__'), root + p);
  try { rmdirSync(root + '.pages-aside'); } catch { /* keep if not empty */ }
}
console.log(`Pages static export ready: apps/${app}/out (output dir for Cloudflare Pages)`);
