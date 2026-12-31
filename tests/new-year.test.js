// New Year 2027: midnight push cron (auth + idempotent) + popup wiring.
const fs = require('fs');
let pass = 0, fail = 0;
const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); c ? pass++ : fail++; };
const api = fs.readFileSync(__dirname + '/../api/app.js', 'utf8');
const app = fs.readFileSync(__dirname + '/../public/app.js', 'utf8');
const vercel = JSON.parse(fs.readFileSync(__dirname + '/../vercel.json', 'utf8'));

check('cron route exists', api.includes("route === 'cron/new-year-push'"));
check('cron requires CRON_SECRET bearer', /new-year-push[\s\S]{0,600}CRON_SECRET/.test(api));
check('idempotent claim marker', api.includes("putIfAbsent('push/new-year-2027-sent.json'"));
check('pushes to all push-subs', api.includes("store.list('push-subs/')"));
check('payload happy new year to write', api.includes("tag: 'new-year-2027'") && api.includes("url: '/#/write'"));
check('expired subs pruned', /new-year-push[\s\S]{0,2000}r\.expired/.test(api));
const cron = vercel.crons.find(c => c.path === '/api/cron/new-year-push');
check('vercel cron 23:00 UTC 31 Dec = midnight Lagos', !!cron && cron.schedule === '0 23 31 12 *');
check('popup once per browser', app.includes("NEW_YEAR_POPUP_KEY='new-year-2027-popup-seen'"));
check('popup local midnight timer', app.includes('new Date(2027,0,1)') && app.includes('setTimeout(maybeShowNewYearPopup'));
check('popup expires 3 Jan', app.includes('new Date(2027,0,3)'));
check('popup not on recipient routes', /maybeShowNewYearPopup\(\)\{\s*\n\s*if\(isRecipientRoute\(\)/.test(app));
check('popup wired in boot', app.includes('maybeShowNewYearPopup(); maybeShowUsernamePopup()'));
check('popup CTA write/auth', app.includes("location.hash='#/write'") && app.includes("localStorage.setItem('after-auth','#/write')"));
console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
