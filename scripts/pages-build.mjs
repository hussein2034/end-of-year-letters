// Cloudflare Pages build: static export. Server-only Next routes (app/api,
// app/auth/callback, middleware) cannot run in a static export, so they are
// moved aside for the export and restored afterwards (even on failure).
// Their Pages equivalents live in apps/web/functions/ (ported incrementally).
import {execSync} from 'node:child_process';
import {existsSync, renameSync} from 'node:fs';
const app = process.argv[2] || 'web';
const root = new URL(`../apps/${app}/`, import.meta.url).pathname;
if (app === 'admin') {
  console.error('Admin pages are server components (cookies + admin-role guard). Static export would drop the guard; port to client+RLS or Pages Functions first. See docs/CLOUDFLARE_PAGES.md');
  process.exit(2);
}
const aside = ['app/api','app/auth','middleware.ts'].filter(p=>existsSync(root+p));
import {mkdirSync} from 'node:fs';
mkdirSync(root+'.pages-aside',{recursive:true});
for (const p of aside) renameSync(root+p, root+'.pages-aside/'+p.replaceAll('/','__'));
try {
  execSync('./node_modules/.bin/next build', {cwd: root, stdio:'inherit', env:{...process.env, PAGES_EXPORT:'1'}});
} finally {
  for (const p of aside.reverse()) renameSync(root+'.pages-aside/'+p.replaceAll('/','__'), root+p);
}
console.log('Pages static export ready: apps/web/out (output dir for Cloudflare Pages)');
