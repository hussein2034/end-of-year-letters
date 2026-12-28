// Perf audit regressions (28 Dec 2026): dead CSS, idle artwork, light home.
const fs = require('fs');
const app = fs.readFileSync(__dirname + '/../public/app.js', 'utf8');
const css = fs.readFileSync(__dirname + '/../public/styles.css', 'utf8');
const api = fs.readFileSync(__dirname + '/../api/app.js', 'utf8');
let pass = 0, fail = 0;
const check = (name, got, want) => {
  if (got === want) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name, 'got', got, 'want', want); }
};
check('hero artwork idle-loaded, not immediate in wireHeroCycle',
  /requestIdleCallback\(loadArt/.test(app) &&
  !/imgs\.forEach\(img=>img\.addEventListener\('load',markReady\)\);\s*loadOpeningAssets/.test(app), true);
check('home does not scan inbox for dot', /api\('inbox'\)\.catch/.test(app), false);
check('home uses notifications unread', /api\('notifications'\)\.catch/.test(app), true);
check('editor fetches single letter', /api\('letters\/' \+ encodeURIComponent\(letterId\)\)/.test(app), true);
check('api single-letter GET exists', /lm && method === 'GET'/.test(api), true);
check('dead bottom-nav CSS removed', /\.bottom-nav/.test(css), false);
check('dead app-links CSS removed', /\.app-links/.test(css), false);
check('search profiles parallel batched', /batch = await Promise\.all\(names\.slice/.test(api), true);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
