// Landing hero artwork: lazy opening-assets must actually fill the images.
// Regression: src="" made img.src read back as the page URL, so the old
// `if(v&&!img.src)` fill never ran — Android showed a broken-image icon in a
// beige box while the label kept cycling (27 Dec 2026 screenshot).
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../public/app.js', 'utf8');
const css = fs.readFileSync(__dirname + '/../public/styles.css', 'utf8');
let pass = 0, fail = 0;
const check = (name, got, want) => {
  if (got === want) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name, 'got', got, 'want', want); }
};
check('no empty src rendered for pending assets', /src="\$\{window\.OPENING_ASSETS/.test(src), false);
check('assetSrcAttr omits src until loaded', /const assetSrcAttr=/.test(src), true);
check('lazy fill compares attribute, not img.src property',
  /img\.getAttribute\('src'\)!==v/.test(src) && !/!img\.src/.test(src), true);
check('hero images use assetSrcAttr', /data-asset="\$\{x\.id\}-thumb"\$\{assetSrcAttr/.test(src), true);
check('cycle holds until next artwork decoded', /if\(!ready\(imgs\[next\]\)\) return;/.test(src), true);
check('ready means complete + naturalWidth', /img\.complete&&img\.naturalWidth>0/.test(src), true);
check('label/dots hidden until first artwork ready',
  /\.hero-cycle:not\(\.is-ready\) \.hero-cycle-label/.test(css), true);
check('artwork fills frame (cover, absolute inset)',
  /\.hero-cycle-img\{position:absolute;inset:0;width:100%;height:100%;object-fit:cover/.test(css), true);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
