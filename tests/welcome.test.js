// Welcome opening animation: inline (paints before app.js), fast, capped,
// reduced-motion safe, no external assets.
const fs=require('fs');
const html=fs.readFileSync(__dirname+'/../public/index.html','utf8');
const app=fs.readFileSync(__dirname+'/../public/app.js','utf8');
let pass=0,fail=0;const check=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);c?pass++:fail++;};
check('welcome markup before app main', html.indexOf('id="welcome"')>-1 && html.indexOf('id="welcome"')<html.indexOf('<main id="app"'));
check('envelope + seal + title', /welcome-env/.test(html)&&/welcome-seal/.test(html)&&/Some words deserve a letter/.test(html));
check('inline CSS animation, no asset load', /@keyframes welcome-seal/.test(html)&&!/welcome[^>]*<img/.test(html));
check('not black/blank background', /#welcome\{[^}]*radial-gradient/.test(html)&&!/#welcome\{[^}]*#000/.test(html));
check('reduced motion disables animation', /prefers-reduced-motion:reduce\)\{#welcome/.test(html)&&/animation:none!important/.test(html));
check('dismiss fast with hard cap', /780-\(performance\.now/.test(app)&&/setTimeout\(dismissWelcome,1150\)/.test(app));
check('boot dismisses welcome', /dismissWelcome\(\); maybeShowMilestonePopup/.test(app));
console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
