// Username announcement popup regressions (28 Dec 2026).
const fs = require('fs');
const app = fs.readFileSync(__dirname + '/../public/app.js', 'utf8');
const css = fs.readFileSync(__dirname + '/../public/styles.css', 'utf8');
let pass = 0, fail = 0;
const check = (name, got, want) => {
  if (got === want) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name, 'got', got, 'want', want); }
};
const popup = app.slice(app.indexOf('USERNAME_POPUP_KEY'), app.indexOf('async function api'));
check('popup copy announces username without link', /Now send a letter straight to a username/.test(popup) && /No link needed/.test(popup), true);
check('CTA text exact', /Claim your username now/.test(popup), true);
check('CTA goes to profile when signed in', /if\(me\)\{ location\.hash='#\/profile'; \}/.test(popup), true);
check('visitor CTA returns to profile after auth', popup.includes("localStorage.setItem('after-auth','#/profile')") && /afterAuth/.test(app), true);
check('once per browser key checked and set', /localStorage\.getItem\(USERNAME_POPUP_KEY\)/.test(popup) && /localStorage\.setItem\(USERNAME_POPUP_KEY/.test(popup), true);
check('recipient routes excluded', /if\(isRecipientRoute\(\)\|\|usernamePopupQueued/.test(popup), true);
check('queues behind other popups', /maintenance-overlay,\.guide-overlay,\.milestone-overlay/.test(popup), true);
check('SVG illustration, no emoji in popup', /<svg viewBox="0 0 220 132"/.test(popup) && !/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(popup), true);
check('wired in boot and route', (app.match(/maybeShowUsernamePopup\(\)/g) || []).length >= 3, true);
check('styles present', /\.username-pop-overlay\{/.test(css) && /\.username-pop-card\{/.test(css), true);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
