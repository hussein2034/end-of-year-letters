// Scroll-drag regression guard: horizontal pan must stay locked on every
// screen. Static checks on the shipped bundle (layout itself is verified
// in a 375px headless browser: scrollWidth === 375 on all routes).
const fs = require('fs');
const css = fs.readFileSync(__dirname + '/../public/styles.css', 'utf8');
const app = fs.readFileSync(__dirname + '/../public/app.js', 'utf8');
const html = fs.readFileSync(__dirname + '/../public/index.html', 'utf8');
let pass = 0, fail = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); cond ? pass++ : fail++; };

check('html+body overflow-x clip', /html\{[^}]*overflow-x:clip/.test(css) && /body\{[^}]*overflow-x:clip/.test(css));
check('overscroll-behavior-x none', (css.match(/overscroll-behavior-x:none/g) || []).length >= 2);
check('body touch-action pan-y only', /body\{[^}]*touch-action:pan-y pinch-zoom/.test(css));
check('html touch-action pan-y only', /html\{touch-action:pan-y pinch-zoom\}/.test(css));
check('nav/editor/overlays/controls pan-y only',
  /#app,\.bottom-nav,\.editor-nav,\.guide-overlay,\.maintenance-overlay,\s*a,button,input,textarea,select,label[^{]*\{touch-action:pan-y pinch-zoom\}/.test(css));
check('no touch-action manipulation/auto left', !/touch-action:(manipulation|auto)/.test(css));
check('inputs 16px (no iOS focus zoom)', /input,textarea,select\{font-size:16px\}/.test(css));
check('guide locks body scroll', app.includes("classList.add('scroll-locked')") && app.includes("classList.remove('scroll-locked')"));
check('scroll-locked css', /body\.scroll-locked\{overflow:hidden/.test(css));
check('inline skeleton locked pre-CSS', /html,body\{overflow-x:hidden;overflow-x:clip;overscroll-behavior-x:none;touch-action:pan-y pinch-zoom\}/.test(html));
check('grids minmax(0,1fr)', /\.board,\.tpl-grid,\.style-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/.test(css));
check('flex children min-width 0', /\.photo-row>\*,\.contact-dev-btns>\*/.test(css));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
