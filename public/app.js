const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let me = null;
/* Welcome opening: inline in index.html so it paints before this script.
   Dismiss fast (never blocks load); hard cap removes it even if boot hangs. */
const welcomeStarted=performance.now();
function dismissWelcome(){
  const w=document.getElementById('welcome'); if(!w||w.classList.contains('done')) return;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait=reducedMotion?0:Math.max(0,780-(performance.now()-welcomeStarted));
  setTimeout(()=>{w.classList.add('done');setTimeout(()=>w.remove(),420);},wait);
}
setTimeout(dismissWelcome,1150);

/* Skeleton (lazy-load) screens — shimmer placeholders matching layout,
   shown instead of "Loading…" text while API data arrives. */
const skelBar=(w,h=14,mt=0)=>`<div class="skel" style="width:${w};height:${h}px;margin-top:${mt}px"></div>`;
function skeleton(kind='list',active){
 const cards=n=>Array.from({length:n},()=>`<div class="card skel-card"><div class="skel skel-ava"></div><div style="flex:1;min-width:0">${skelBar('55%',16)}${skelBar('75%',12,9)}</div><div class="skel" style="width:52px;height:24px;border-radius:999px"></div></div>`).join('');
 const hero=`<div class="hero-card skel-hero"><div style="flex:1">${skelBar('40%',11)}${skelBar('85%',26,12)}${skelBar('65%',26,8)}<div class="skel" style="width:140px;height:42px;border-radius:999px;margin-top:16px"></div></div><div class="skel" style="width:138px;height:105px;border-radius:16px;flex:0 0 auto"></div></div>`;
 const head=`${skelBar('34%',11)}${skelBar('62%',30,12)}${skelBar('78%',14,10)}`;
 let body='';
 if(kind==='home') body=head+hero+skelBar('45%',18,22)+cards(2)+`<div class="card">${skelBar('40%',11)}${skelBar('80%',20,10)}${skelBar('55%',13,9)}</div>`;
 else if(kind==='grid') body=head+`<div class="skel-grid">${'<div class="skel" style="height:150px;border-radius:20px"></div>'.repeat(4)}</div>`+cards(1);
 else if(kind==='editor') body=`${skelBar('30%',11)}${skelBar('55%',30,12)}<div class="skel" style="height:6px;border-radius:99px;margin:18px 0"></div><div class="card">${skelBar('35%',13)}<div class="skel" style="height:50px;border-radius:14px;margin-top:10px"></div>${skelBar('35%',13,18)}<div class="skel" style="height:110px;border-radius:14px;margin-top:10px"></div></div><div class="skel" style="height:52px;border-radius:999px;margin-top:16px"></div>`;
 else body=head+`<div class="skel-chips">${'<div class="skel" style="width:74px;height:36px;border-radius:999px"></div>'.repeat(3)}</div><div class="skel" style="height:50px;border-radius:999px;margin:12px 0 4px"></div>`+cards(3);
 app.innerHTML=`<div class="skel-screen" role="status" aria-label="Loading">${body}</div>${active&&me?nav(active):''}`;
}
/* opening-assets.js (128KB of artwork) loads lazily, off the critical path.
   Never render src="" for a pending asset: Android Chrome shows a broken-image
   icon, and img.src then reads back as the page URL (truthy), which used to
   stop the lazy fill below from ever setting the real artwork. */
let openingAssetsPromise=null;
const assetSrcAttr=key=>{const v=window.OPENING_ASSETS?.[key];return v?` src="${v}"`:'';};
function fillOpeningAssets(){
 document.querySelectorAll('img[data-asset]').forEach(img=>{
  const v=window.OPENING_ASSETS?.[img.dataset.asset];
  if(v&&img.getAttribute('src')!==v) img.src=v;
 });
}
function loadOpeningAssets(){
 if(window.OPENING_ASSETS){fillOpeningAssets();return Promise.resolve();}
 if(!openingAssetsPromise) openingAssetsPromise=new Promise(res=>{
  const s=document.createElement('script'); s.src='/opening-assets.js?v=e185e074'; s.async=true;
  s.onload=()=>{fillOpeningAssets();res();};
  s.onerror=()=>{openingAssetsPromise=null;res();}; document.head.appendChild(s);});
 return openingAssetsPromise;
}
/* Contact Developer — direct WhatsApp + Gmail, shown on Home, Login, Signup, Profile */
/* Lazy enhancement modules (username/direct/nav physics/memory book):
   never loaded on the visitor landing path, so boot stays light. */
const PLUS_V='20261229b';
let plusPromise=null, bookPromise=null;
function loadPlus(){
  if(window.LettersPlus) return Promise.resolve(window.LettersPlus);
  if(plusPromise) return plusPromise;
  plusPromise=new Promise((resolve,reject)=>{
    const css=document.createElement('link');css.rel='stylesheet';css.href='/plus.css?v='+PLUS_V;
    document.head.appendChild(css);
    const sc=document.createElement('script');sc.src='/letters-plus.js?v='+PLUS_V;sc.async=true;
    sc.onload=()=>resolve(window.LettersPlus);sc.onerror=reject;
    document.head.appendChild(sc);
  });
  return plusPromise;
}
function loadBook(){
  if(window.MemoryBook) return Promise.resolve(window.MemoryBook);
  if(bookPromise) return bookPromise;
  bookPromise=loadPlus().then(()=>new Promise((resolve,reject)=>{
    const sc=document.createElement('script');sc.src='/memory-book.js?v='+PLUS_V;sc.async=true;
    sc.onload=()=>resolve(window.MemoryBook);sc.onerror=reject;
    document.head.appendChild(sc);
  }));
  return bookPromise;
}
const idleLoadPlus=()=>{ if(!me) return;
  const run=()=>loadPlus().then(x=>x&&x.enhanceNav()).catch(()=>{});
  if(window.requestIdleCallback) requestIdleCallback(run,{timeout:2500}); else setTimeout(run,600);
};
const WA_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22c5.46 0 9.9-4.45 9.9-9.91C21.94 6.45 17.5 2 12.04 2zm0 18.13a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 4.54 0 8.23 3.7 8.23 8.24 0 4.55-3.7 8.24-8.24 8.24zm4.52-6.16c-.25-.13-1.47-.72-1.69-.81-.23-.08-.4-.12-.56.13-.17.25-.64.8-.78.97-.15.16-.29.18-.54.06-.25-.13-1.05-.38-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.6.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.16-.48-.28z"/></svg>';
const MAIL_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/></svg>';
function contactDeveloper() {
  return `<section class="card contact-dev" aria-label="Contact developer">
  <strong>Contact Developer</strong>
  <p class="sub">Need help or found a bug? Talk to Iconic Kreation directly.</p>
  <div class="contact-dev-btns">
  <a class="contact-btn wa" href="https://wa.me/2348161384904?text=Hello%20Iconic%20Kreation%2C%20I%20need%20help%20with%20End-of-Year%20Letters." target="_blank" rel="noopener noreferrer">${WA_ICON}<span>WhatsApp</span></a>
  <a class="contact-btn mail" href="mailto:husseinkuti2020@gmail.com?subject=End-of-Year%20Letters%20support">${MAIL_ICON}<span>Gmail</span></a>
  </div></section>`;
}
const isUnavailable = e => !!e && (e.status === 0 || e.status >= 500 ||
  ['maintenance', 'OLD_LETTER_UNAVAILABLE', 'STORAGE_UNAVAILABLE', 'STORE_ACCESS', 'STORE_NETWORK', 'NETWORK'].includes(e.code));
/* Graceful inline error (no modal): a dismissible banner inside the page
   with a retry, so failures never block the whole screen. */
function showInlineError(retry, detail) {
  document.querySelector('.inline-error')?.remove();
  const banner = document.createElement('section');
  banner.className = 'card inline-error'; banner.setAttribute('role', 'alert');
  banner.innerHTML = `<strong>Something went wrong</strong>
    <p class="sub" style="text-align:left">${esc(detail ||
      'Please try again in a moment. Your letters are safe.')}</p>
    <div class="inline-error-btns">
      <button class="btn" type="button" data-retry>Try again</button>
      <button class="btn ghost" type="button" data-dismiss>Dismiss</button>
    </div>`;
  app.prepend(banner);
  banner.querySelector('[data-dismiss]').onclick = () => banner.remove();
  banner.querySelector('[data-retry]').onclick = async ev => {
    ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Checking…';
    banner.remove();
    try { await (retry || (() => location.reload()))(); }
    catch (e) { if (!isUnavailable(e)) showInlineError(retry, e.message); }
  };
}
function showOldAccountPopup(email,onCreate) {
  if (document.querySelector('.legacy-overlay')) return;
  document.body.classList.add('scroll-locked');
  const overlay=document.createElement('div'); overlay.className='legacy-overlay';
  overlay.innerHTML=`<div class="legacy-modal" role="dialog" aria-modal="true" aria-labelledby="legacy-title" aria-describedby="legacy-body">
    <div class="legacy-seal" aria-hidden="true">✦</div><p class="eyebrow">End-of-year letters</p>
    <h2 id="legacy-title">We're truly sorry — please create a new account</h2>
    <p class="sub" id="legacy-body">Accounts created before our storage upgrade can't sign in yet. This move is a step toward a safer, better app for you — your old letters are safe, never public, and we're working to restore them. Create a new account with the same email to keep writing today.</p>
    <button class="btn" id="legacy-primary" type="button">Create new account</button>
    <button class="btn ghost" id="legacy-secondary" type="button" style="margin-top:10px">Try again</button>
    <p class="note">When restoration completes, old letters return to this email.</p></div>`;
  document.body.appendChild(overlay); app.setAttribute('aria-hidden','true');
  const close=()=>{overlay.remove();document.body.classList.remove('scroll-locked');app.removeAttribute('aria-hidden');};
  overlay.querySelector('#legacy-primary').onclick=()=>{close();onCreate(email);};
  overlay.querySelector('#legacy-secondary').onclick=close;
  overlay.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
  overlay.querySelector('#legacy-primary').focus();
}
/* Username announcement popup — once per browser, never on recipient
   letter links. Queues behind guide popup. */
const USERNAME_POPUP_KEY='username-popup-2026-12-28-seen';
let usernamePopupQueued=false;
function maybeShowUsernamePopup(){
  if(isRecipientRoute()||usernamePopupQueued||document.querySelector('.username-pop-overlay')) return;
  try{ if(localStorage.getItem(USERNAME_POPUP_KEY)) return; }catch(e){}
  usernamePopupQueued=true;
  setTimeout(()=>{
    usernamePopupQueued=false;
    if(isRecipientRoute()) return;
    try{ if(localStorage.getItem(USERNAME_POPUP_KEY)) return; }catch(e){}
    if(document.querySelector('.guide-overlay')){
      setTimeout(maybeShowUsernamePopup,1200); return;
    }
    const overlay=document.createElement('div'); overlay.className='username-pop-overlay';
    overlay.innerHTML=`<div class="username-pop-card" role="dialog" aria-modal="true" aria-labelledby="username-pop-title" aria-describedby="username-pop-body">
      <button class="username-pop-close" type="button" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
      <div class="username-pop-art" aria-hidden="true">
        <svg viewBox="0 0 220 132" role="img">
          <rect x="28" y="34" width="128" height="82" rx="12" fill="#fffdf7" stroke="#e7d6b8" stroke-width="2"/>
          <path d="M32 42l60 44 60-44" fill="none" stroke="#c69c4a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M34 112l42-34M150 112l-42-34" fill="none" stroke="#e7d6b8" stroke-width="2.5" stroke-linecap="round"/>
          <circle cx="92" cy="86" r="17" fill="#5a0f1e"/>
          <path d="M92 77l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.9-5.4 2.9 1-6-4.3-4.2 6-.9z" fill="#e8c678"/>
          <path d="M156 66h34M178 54l12 12-12 12" fill="none" stroke="#5a0f1e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="178" cy="30" r="24" fill="#5a0f1e"/>
          <text x="178" y="40" text-anchor="middle" font-family="Inter,sans-serif" font-size="27" font-weight="700" fill="#fffdf7">@</text>
        </svg>
      </div>
      <p class="eyebrow username-pop-eyebrow">New on Letters</p>
      <h2 id="username-pop-title">Now send a letter straight to a username</h2>
      <p class="sub" id="username-pop-body">No link needed. Search their @username, send named or anonymous, and it lands in their inbox. Claim yours so people can send to you too.</p>
      <button class="btn username-pop-cta" type="button">Claim your username now</button>
      <button class="btn ghost username-pop-later" type="button">Maybe later</button>
    </div>`;
    document.body.appendChild(overlay);
    document.body.classList.add('scroll-locked');
    const close=()=>{
      try{ localStorage.setItem(USERNAME_POPUP_KEY,String(Date.now())); }catch(e){}
      overlay.remove();
      if(!document.querySelector('.guide-overlay')) document.body.classList.remove('scroll-locked');
    };
    overlay.querySelector('.username-pop-close').onclick=close;
    overlay.querySelector('.username-pop-later').onclick=close;
    overlay.addEventListener('click',e=>{ if(e.target===overlay) close(); });
    overlay.addEventListener('keydown',e=>{ if(e.key==='Escape') close(); });
    overlay.querySelector('.username-pop-cta').onclick=()=>{
      close();
      if(me){ location.hash='#/profile'; }
      else {
        try{ localStorage.setItem('after-auth','#/profile'); }catch(e){}
        location.hash='#/auth';
      }
    };
    overlay.querySelector('.username-pop-cta').focus({preventScroll:true});
  },900);
}
/* Happy New Year 2027 popup — fires at local midnight into 1 Jan 2027
   if the app is open, or on first open on 1-2 Jan. Once per browser,
   never on recipient letter links, queues behind other popups. */
const NEW_YEAR_POPUP_KEY='new-year-2027-popup-seen';
function maybeShowNewYearPopup(){
  if(isRecipientRoute()||document.querySelector('.new-year-pop-overlay')) return;
  try{ if(localStorage.getItem(NEW_YEAR_POPUP_KEY)) return; }catch(e){}
  const now=new Date(), start=new Date(2027,0,1), end=new Date(2027,0,3);
  if(now<start){ setTimeout(maybeShowNewYearPopup, Math.min(start-now, 2147483647)); return; }
  if(now>=end) return;
  if(document.querySelector('.guide-overlay,.username-pop-overlay')){
    setTimeout(maybeShowNewYearPopup,1500); return;
  }
  const overlay=document.createElement('div'); overlay.className='username-pop-overlay new-year-pop-overlay';
  overlay.innerHTML=`<div class="username-pop-card" role="dialog" aria-modal="true" aria-labelledby="new-year-pop-title" aria-describedby="new-year-pop-body">
    <button class="username-pop-close" type="button" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
    <div class="username-pop-art" aria-hidden="true">
      <svg viewBox="0 0 220 132" role="img">
        <rect x="46" y="34" width="128" height="82" rx="12" fill="#fffdf7" stroke="#e7d6b8" stroke-width="2"/>
        <path d="M50 42l60 44 60-44" fill="none" stroke="#c69c4a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="110" cy="86" r="17" fill="#5a0f1e"/>
        <path d="M110 77l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.9-5.4 2.9 1-6-4.3-4.2 6-.9z" fill="#e8c678"/>
        <path d="M30 22l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM190 18l2.4 5.6L198 26l-5.6 2.4L190 34l-2.4-5.6L182 26l5.6-2.4z" fill="#c69c4a"/>
      </svg>
    </div>
    <p class="eyebrow username-pop-eyebrow">Letters</p>
    <h2 id="new-year-pop-title">Happy New Year! 🎉</h2>
    <p class="sub" id="new-year-pop-body">2027 is here. Thank you for sealing 2026 with us — who gets your first letter of the year?</p>
    <button class="btn username-pop-cta" type="button">Write my first letter</button>
    <button class="btn ghost username-pop-later" type="button">Maybe later</button>
  </div>`;
  document.body.appendChild(overlay);
  document.body.classList.add('scroll-locked');
  const close=()=>{
    try{ localStorage.setItem(NEW_YEAR_POPUP_KEY,String(Date.now())); }catch(e){}
    overlay.remove();
    if(!document.querySelector('.guide-overlay,.username-pop-overlay')) document.body.classList.remove('scroll-locked');
  };
  overlay.querySelector('.username-pop-close').onclick=close;
  overlay.querySelector('.username-pop-later').onclick=close;
  overlay.addEventListener('click',e=>{ if(e.target===overlay) close(); });
  overlay.addEventListener('keydown',e=>{ if(e.key==='Escape') close(); });
  overlay.querySelector('.username-pop-cta').onclick=()=>{
    close();
    if(me){ location.hash='#/write'; }
    else {
      try{ localStorage.setItem('after-auth','#/write'); }catch(e){}
      location.hash='#/auth';
    }
  };
  overlay.querySelector('.username-pop-cta').focus({preventScroll:true});
}
async function api(path, opts = {}) {
  const { retry, ...fetchOpts } = opts;
  let r;
  try {
    r = await fetch('/api/' + path, { headers: { 'Content-Type': 'application/json' }, ...fetchOpts,
      body: fetchOpts.body ? JSON.stringify(fetchOpts.body) : undefined });
  } catch (cause) {
    const e = new Error('Connection problem. Check your internet and try again.');
    e.code = 'NETWORK'; e.status = 0; e.cause = cause;
    showInlineError(retry || (() => location.reload()), e.message);
    throw e;
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(d.error || 'Something went wrong.'); e.code = d.code; e.status = r.status; e.data = d;
    // Storage/API failure is a graceful inline error — never a missing
    // letter, and never a blocking popup. Recipient old-link errors are
    // rendered inline by the recipient screen itself.
    if (isUnavailable(e) && e.code !== 'OLD_LETTER_UNAVAILABLE')
      showInlineError(retry || (() => location.reload()), e.message);
    throw e;
  }
  return d;
}
const envelope = (label='',style='wax') => style==='scroll'
 ? `<div class="env-wrap style-scroll"><div class="scroll-stage" id="env" aria-label="Rolled parchment scroll tied with a burgundy ribbon">
     <div class="scroll-sheet"><span></span><span></span><span></span><span></span></div>
     <div class="scroll-roll scroll-roll-top"><i></i><b></b></div>
     <div class="scroll-roll scroll-roll-bottom"><i></i><b></b></div>
     <div class="scroll-ribbon"><i class="bow bow-l"></i><i class="bow bow-r"></i><i class="knot">✦</i><i class="tail tail-l"></i><i class="tail tail-r"></i></div>
    </div>${label ? `<p class="env-caption">${esc(label)}</p>` : ''}</div>`
 : `<div class="env-wrap style-${style}"><div class="envelope env-${style}" id="env">
  <div class="letter-in"></div><div class="flap"></div><div class="seal">✦</div></div>${label ? `<p class="env-caption">${esc(label)}</p>` : ''}</div>`;

const OPENING_STYLES=[
 {id:'wax',name:'Classic wax',desc:'Kraft envelope · burgundy seal cracks'},
 {id:'trifold',name:'Old tri-fold',desc:'Aged paper · panels unfold'},
 {id:'scroll',name:'Scroll',desc:'Parchment · ribbon unties'},
 {id:'modern',name:'Modern black',desc:'Charcoal envelope · gold seal'}];
const styleName=id=>(OPENING_STYLES.find(x=>x.id===id)||OPENING_STYLES[0]).name;
function stylePicker(selected='wax',attr='data-style'){
 loadOpeningAssets();
 const sel=OPENING_STYLES.some(x=>x.id===selected)?selected:'wax';
 return `<div class="style-picker" data-style-picker>
  <div class="style-preview play" data-style-preview aria-label="Preview: ${styleName(sel)} opening">
   ${[1,2,3].map(i=>`<img class="style-frame f${i}" data-asset="${sel}-${i}"${assetSrcAttr(`${sel}-${i}`)} alt="" ${i===1?'':'loading="lazy"'} decoding="async">`).join('')}
   <span class="style-preview-label"><strong data-style-preview-name>${styleName(sel)}</strong><small>Sealed → opening → open</small></span>
   <button type="button" class="style-replay" data-style-replay aria-label="Replay opening preview">↻ Replay</button>
  </div>
  <div class="style-grid" role="radiogroup" aria-label="Opening style">
  ${OPENING_STYLES.map(x=>`<button type="button" role="radio" aria-checked="${sel===x.id}" class="style-opt ${sel===x.id?'on':''}" ${attr}="${x.id}">
    <span class="style-thumb"><img data-asset="${x.id}-thumb"${assetSrcAttr(`${x.id}-thumb`)} alt="${x.name} envelope preview" loading="lazy" decoding="async"><i class="style-check" aria-hidden="true">✓</i></span>
    <strong>${x.name}</strong><small>${x.desc}</small></button>`).join('')}
  </div><p class="note style-hint">Tap a style to preview how it opens.</p></div>`;
}
function wireStylePicker(attr,onPick){
 const picker=document.querySelector('[data-style-picker]'); if(!picker)return;
 const preview=picker.querySelector('[data-style-preview]');
 const play=()=>{preview.classList.remove('play');void preview.offsetWidth;preview.classList.add('play');};
 // If artwork was still lazy-loading, restart the preview once it lands so
 // the sealed → opening → open animation plays on real frames, not blanks.
 if(!window.OPENING_ASSETS) loadOpeningAssets().then(()=>{if(picker.isConnected){fillOpeningAssets();play();}});
 picker.querySelector('[data-style-replay]').onclick=e=>{e.stopPropagation();play();};
 picker.querySelectorAll(`[${attr}]`).forEach(b=>b.onclick=()=>{
  const id=b.getAttribute(attr);
  picker.querySelectorAll(`[${attr}]`).forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-checked',on);});
  preview.querySelectorAll('.style-frame').forEach((img,i)=>{img.dataset.asset=`${id}-${i+1}`;const v=window.OPENING_ASSETS?.[`${id}-${i+1}`];if(v)img.src=v;else img.removeAttribute('src');});
  if(!window.OPENING_ASSETS) loadOpeningAssets().then(()=>{if(picker.isConnected){fillOpeningAssets();play();}});
  preview.querySelector('[data-style-preview-name]').textContent=styleName(id);
  preview.setAttribute('aria-label',`Preview: ${styleName(id)} opening`);
  play(); onPick(id);
 });
}
/* Home hero: cycle the four opening styles every 3s (static if reduced motion) */
let heroCycleTimer=null, heroCycleObserver=null;
function stopHeroCycle(){
 if(heroCycleTimer){clearInterval(heroCycleTimer);heroCycleTimer=null;}
 if(heroCycleObserver){heroCycleObserver.disconnect();heroCycleObserver=null;}
}
function heroCycle(){
 // Artwork load is scheduled idle in wireHeroCycle (96KB gzip must not
 // compete with boot/fonts).
 return `<div class="hero-cycle" data-hero-cycle data-style="wax" role="img"
   aria-label="Four opening styles: Classic wax, Old tri-fold, Scroll and Modern black">
  ${OPENING_STYLES.map((x,i)=>`<img class="hero-cycle-img${i===0?' on':''}" data-hero-img="${x.id}"
    data-asset="${x.id}-thumb"${assetSrcAttr(`${x.id}-thumb`)} alt="" width="276" height="210" decoding="async"
    ${i===0?'fetchpriority="high"':''}>`).join('')}
  <span class="hero-cycle-label" data-hero-label aria-hidden="true">${OPENING_STYLES[0].name}</span>
  <span class="hero-cycle-dots" aria-hidden="true">${OPENING_STYLES.map((_,i)=>`<i class="${i===0?'on':''}"></i>`).join('')}</span>
 </div>`;
}
function wireHeroCycle(){
 stopHeroCycle();
 const root=document.querySelector('[data-hero-cycle]');
 if(!root) return;
 const imgs=[...root.querySelectorAll('[data-hero-img]')];
 const dots=[...root.querySelectorAll('.hero-cycle-dots i')];
 const label=root.querySelector('[data-hero-label]');
 const ready=img=>!!img&&img.complete&&img.naturalWidth>0;
 const markReady=()=>{if(ready(imgs[0]))root.classList.add('is-ready');};
 imgs.forEach(img=>img.addEventListener('load',markReady));
 // Idle-load artwork; calling loadOpeningAssets() here directly defeated
 // the deferral and put 96KB gzip back on the critical path.
 const loadArt=()=>loadOpeningAssets().then(()=>{fillOpeningAssets();markReady();});
 if(window.OPENING_ASSETS) loadArt();
 else if(window.requestIdleCallback) requestIdleCallback(loadArt,{timeout:1800});
 else setTimeout(loadArt,900);
 markReady();
 if(matchMedia('(prefers-reduced-motion: reduce)').matches) return; // static first style
 let idx=0, onscreen=true;
 if('IntersectionObserver' in window){
  heroCycleObserver=new IntersectionObserver(es=>{onscreen=es[0].isIntersecting;},{threshold:.15});
  heroCycleObserver.observe(root);
 }
 heroCycleTimer=setInterval(()=>{
  if(!root.isConnected){stopHeroCycle();return;}
  if(document.hidden||!onscreen) return; // pause offscreen / hidden tab, no catch-up
  markReady();
  const next=(idx+1)%OPENING_STYLES.length;
  if(!ready(imgs[next])) return; // artwork still loading: hold label/dots, retry next tick
  idx=next;
  imgs.forEach((img,i)=>img.classList.toggle('on',i===idx));
  dots.forEach((d,i)=>d.classList.toggle('on',i===idx));
  root.dataset.style=OPENING_STYLES[idx].id;
  if(label) label.textContent=OPENING_STYLES[idx].name;
 },3000);
}
/* Day greeting in the viewer's own timezone (Intl local hour) */
function timeGreeting(date=new Date(),timeZone){
 const opts={hour:'numeric',hourCycle:'h23'};
 if(timeZone) opts.timeZone=timeZone;
 const hour=parseInt(new Intl.DateTimeFormat('en-GB',opts).format(date),10)%24;
 if(hour>=5&&hour<12) return 'Good morning';
 if(hour>=12&&hour<17) return 'Good afternoon';
 return 'Good evening';
}
let greetingTimer=null;
function stopGreetingTimer(){if(greetingTimer){clearInterval(greetingTimer);greetingTimer=null;}}
function wireGreeting(){
 stopGreetingTimer();
 const el=document.querySelector('[data-day-greeting]');
 if(!el) return;
 const update=()=>{const g=timeGreeting();if(el.textContent!==g)el.textContent=g;};
 update();
 greetingTimer=setInterval(()=>{if(!el.isConnected){stopGreetingTimer();return;}update();},30000);
}
const homeBtn=(href='/')=>`<p class="home-row"><a class="home-link" href="${href}">← Home</a></p>`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function recipientShell() {
  app.innerHTML = `<div class="fade">${homeBtn()}<p class="eyebrow">A letter for you</p>
    <h1>Something arrived in the post.</h1>
    <p class="sub">Enter your name to break the seal.</p>
    ${envelope('Sealed')}
    <label>Your name</label><input id="rname" autocomplete="name" placeholder="Your name" disabled>
    <p class="err" id="err"></p>
    <button class="btn" id="open" disabled>Open my letter</button>
    <p class="note">Private · only opened with your name.</p></div>`;
}
function isRecipientRoute() {
  const q = new URLSearchParams(location.search);
  return /^\/l\//.test(location.pathname) || !!(q.get('l') || q.get('letter')) ||
    /^#\/?l\//.test(location.hash);
}
function initialPaint() {
  // Paint instantly: sealed envelope for recipients, landing for creators.
  if (isRecipientRoute()) recipientShell(); else landing();
}
async function boot() {
  initialPaint(); // paint instantly; API confirms in background
  let st = null;
  try { st = await api('boot', { retry: boot }); }
  catch (e) {
    if (isUnavailable(e)) { dismissWelcome(); return; } // inline error banner already shown
  }
  if (st && st.maintenance) {
    showInlineError(boot, 'Letters is temporarily unavailable. Your letters are safe — please try again shortly.');
    dismissWelcome(); return;
  }
  me = (st && st.user) || null;
  if (me || isRecipientRoute() || location.hash.replace(/^#\/?/, '')) route(); // else painted landing stands
  dismissWelcome(); maybeShowNewYearPopup(); maybeShowUsernamePopup(); idleLoadPlus();
}
addEventListener('hashchange', route);
const cleanToken = raw => {
  let t = String(raw || '');
  try { t = decodeURIComponent(t); } catch (e) {}
  const m = t.match(/[A-Za-z0-9_-]{20,}/); // strip punctuation/spaces apps add when sharing
  return m ? m[0] : t.trim();
};
let routeSeq = 0; // async pages must not overwrite a newer route
function route() {
  routeSeq++;
  stopHeroCycle(); stopGreetingTimer();
  if (!document.querySelector('.guide-overlay')) document.body.classList.remove('scroll-locked');
  const pathMatch = location.pathname.match(/^\/l\/([^/?#]+)/);
  const q = new URLSearchParams(location.search);
  if (pathMatch) { recipient(cleanToken(pathMatch[1])); scrollTo(0, 0); return; }
  if (q.get('l') || q.get('letter')) { recipient(cleanToken(q.get('l') || q.get('letter'))); scrollTo(0, 0); return; }
  const h = location.hash.replace(/^#\/?/, '');
  const [page, arg] = h.split('/');
  ({ '': landing, home, write: () => editor(null), auth, dashboard, photos: photosPage, profile, inbox, notifications, business, guide: () => { home(); setTimeout(()=>startGuide(0),50); }, edit: () => editor(arg),
     privacy, admin, birthdays: birthdaysSoon, reset: () => resetPassword(arg), l: () => recipient(cleanToken(arg)) }[page] || landing)();
  scrollTo(0, 0);
  maybeShowUsernamePopup();
  if(me&&window.LettersPlus){LettersPlus.enhanceNav();LettersPlus.placeIndicator(true);LettersPlus.refreshBadge();} else if(me) idleLoadPlus();
}



/* Browser push opt-in (direct-letter arrival). SW registers only on tap. */
function pushCard(){return `<div class="card" id="push-card"><strong>Push notifications</strong>
 <p class="sub">Get notified the moment a letter lands in your inbox, even when the app is closed.</p>
 <p class="err" id="push-err"></p>
 <button class="btn ghost" id="push-toggle" type="button">Checking…</button></div>`;}
function urlB64ToBytes(s){const pad='='.repeat((4-s.length%4)%4);const raw=atob((s+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0));}
async function wirePushCard(){
 const btn=$('#push-toggle'); if(!btn)return;
 const err=m=>{const e=$('#push-err');if(e)e.textContent=m||'';};
 if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){
   btn.textContent='Not supported on this browser';btn.disabled=true;return;}
 let reg=null,sub=null;
 try{reg=await navigator.serviceWorker.getRegistration('/');if(reg)sub=await reg.pushManager.getSubscription();}catch(e){}
 const draw=()=>{btn.textContent=sub?'Turn off push notifications':'Turn on push notifications';btn.disabled=false;};
 draw();
 btn.onclick=async()=>{btn.disabled=true;err('');
  try{
   if(sub){const endpoint=sub.endpoint;await sub.unsubscribe();
     await api('push/unsubscribe',{method:'POST',body:{endpoint}}).catch(()=>{});
     sub=null;draw();return;}
   const perm=await Notification.requestPermission();
   if(perm!=='granted'){err('Notifications are blocked. Allow them in your browser settings, then try again.');draw();return;}
   reg=await navigator.serviceWorker.register('/sw.js');
   await navigator.serviceWorker.ready;
   const {publicKey}=await api('push/vapid-public');
   sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlB64ToBytes(publicKey)});
   await api('push/subscribe',{method:'POST',body:{subscription:sub.toJSON()}});
   draw();
  }catch(e){err(e.message||'Could not enable push notifications.');draw();}
 };
}

/* Dec 28 redesign: date eyebrow + Birthdays (coming soon, inaccessible) */
function dateEyebrow(){const d=new Date();const days=['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];const mon=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];return days[d.getDay()]+' · '+mon[d.getMonth()]+' '+d.getDate();}
const CAKE_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21h16M5 21v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6"/><path d="M5 17c2 1.4 4-1.4 6 0s4-1.4 6 0 2 .8 2 .8"/><path d="M12 9V6.5"/><path d="M12 3.2c.9 1 .9 2 0 3-.9-1-.9-2 0-3z"/></svg>';
function birthdayCard(){return `<section class="bday-card" aria-label="Birthdays coming soon">
 <div class="bday-main"><span class="bday-icon">${CAKE_ICON}</span><div><strong>Never miss a birthday.</strong>
 <p>Birthday letters, countdowns and surprises are on the way.</p></div>
 <span class="soon-badge">Coming soon</span></div>
 <div class="bday-tiles" aria-hidden="true"><span><b>--</b><i>days</i></span><span><b>--</b><i>hrs</i></span><span><b>--</b><i>min</i></span></div>
 <button class="btn" type="button" disabled aria-disabled="true">Write birthday letter — coming soon</button></section>`;}
function birthdaysSoon(){const html=`<p class="eyebrow">${dateEyebrow()}</p><h1 class="page-h">Never miss<br>a birthday.</h1>
 ${birthdayCard()}<p class="note" style="text-align:left">This feature is still being finished, so it can't be opened yet. Your letters, inbox and share links keep working as normal.</p>
 <a class="btn ghost" href="#/home">Back home</a>`;
 if(me)shell('home',html);else app.innerHTML=`<div class="fade">${html}</div>`;}
function heroCard(ctaHref,ctaText){return `<div class="hero-card2"><div class="hero-panel"><div class="hero-env">${heroCycle()}</div><span class="hero-stamp" aria-hidden="true">L</span></div>
 <div class="hero-body"><p class="hero-title">Something arrived in the post</p>
 <p class="hero-sub">Sealed for you · break the seal when you're ready</p>
 <a class="btn" href="${ctaHref}">${ctaText}</a></div></div>`;}

/* C1 landing */
function landing() {
  app.innerHTML = `<div class="fade"><p class="eyebrow">${dateEyebrow()}</p>
  <h1 class="page-h">Some words<br>deserve a letter.</h1>
  <p class="sub">Write it, add up to five photos with notes, send it to a username or share one private link. They enter their name — and break the seal.</p>
  ${birthdayCard()}
  ${heroCard('#/write','Write a letter')}
  <p class="note" style="text-align:left">A letter, sealed with care. Start writing now — no account needed.
  Sign up only to save or publish.</p>
  ${me ? `<a class="btn ghost" href="#/dashboard">My letters</a>` : `<a class="btn ghost" href="#/auth">Log in</a>`}
  <a class="prompt-card" href="#/write"><p class="eyebrow">✦ Today's prompt</p>
  <p class="prompt-title">Who made your year softer?</p><p>Write it in 2 minutes →</p></a>
  ${contactDeveloper()}
  <p class="note"><a href="#/privacy">Privacy</a></p></div>${me?nav('home'):''}`;
  wireHeroCycle();
}

/* C2 auth */
function auth() {
  let mode = 'signup', prefillEmail = '';
  const draw = () => { app.innerHTML = `<div class="fade"><p class="eyebrow">Your letters</p>
    <h2>${mode === 'signup' ? 'Create your account' : 'Welcome back'}</h2>
    <p class="sub">Your draft comes with you. An account is only needed to save and publish.</p>
    <div class="card">${mode === 'signup' ? '<label>Your name (optional)</label><input id="name" autocomplete="name" placeholder="e.g. Amara O.">' : ''}
    <label>Email</label><input id="email" type="email" autocomplete="email" value="${esc(prefillEmail)}">
    <label>Password</label><input id="pass" type="password" autocomplete="${mode==='signup'?'new-password':'current-password'}">
    <p class="err" id="err"></p>
    <button class="btn" id="go">${mode === 'signup' ? 'Sign up' : 'Log in'}</button>
    <p class="note">${mode === 'signup' ? 'Already have an account?' : 'New here?'}
      <a href="#" id="swap">${mode === 'signup' ? 'Log in' : 'Sign up'}</a> · <a href="#/privacy">Privacy</a></p>
    ${mode === 'login' ? '<p class="note"><a href="#" id="forgot">Forgot your password?</a></p>' : ''}</div>
    ${contactDeveloper()}
    <p class="copyright">© Iconic Kreation 2026</p></div>`;
    $('#swap').onclick = e => { e.preventDefault(); mode = mode === 'signup' ? 'login' : 'signup'; draw(); };
    if ($('#forgot')) $('#forgot').onclick = async e => { e.preventDefault();
      const email = $('#email').value.trim();
      if (!email) { $('#err').textContent = 'Enter your email first, then tap Forgot your password.'; return; }
      try { const d = await api('auth/forgot-password', { method:'POST', body:{ email } });
        $('#err').style.color = 'inherit'; $('#err').textContent = d.message;
      } catch (err) { $('#err').textContent = err.message; } };
    $('#go').onclick = async () => {
      try { const d = await api('auth/' + mode, { method: 'POST', body: { email: $('#email').value, password: $('#pass').value,
          name: $('#name') ? $('#name').value : undefined } });
        me = { email: d.email, name: d.name || null };
        const afterAuth = localStorage.getItem('after-auth');
        if (afterAuth) localStorage.removeItem('after-auth');
        location.hash = afterAuth || (localStorage.getItem('draft') ? '#/write' : '#/dashboard');
      } catch (e) {
        if (mode === 'login' && e.code === 'OLD_ACCOUNT_OR_WRONG') {
          const email = $('#email').value;
          showOldAccountPopup(email, em => { mode = 'signup'; prefillEmail = em; draw(); $('#pass')?.focus(); });
        } else $('#err').textContent = e.message;
      }
    };
  }; draw();
}

/* C3 dashboard */
async function dashboard() {
  if (!me) return location.hash = '#/auth';
  const seq = routeSeq;
  skeleton('list','letters');
  const { letters } = await api('letters');
  if (seq !== routeSeq) return; // user already navigated away
  const row=l=>`<div class="card letter-card" data-id="${l.id}" data-status="${l.status}" data-name="${esc((l.recipient||'').toLowerCase())}">
      <div class="env-thumb"><span>✦</span></div>
      <div class="lc-main"><strong>${esc(l.recipient || 'Untitled letter')}</strong>
      <span class="lc-meta">${l.status==='opened'?'Opened':l.status==='ready'||l.published?'Ready to send':'Draft'}${l.openedAt?' · '+new Date(l.openedAt).toLocaleDateString():''}${(l.photos||[]).length?' · '+(l.photos||[]).length+' photos':''}</span></div>
      <span class="pill ${l.status}">${l.status}</span></div>`;
  app.innerHTML = `<div class="fade">${homeBtn('#/home')}<h2 class="page-title">My Letters</h2>
    <p class="sub">Drafts, sent &amp; sealed with love</p>
    <div class="chips"><button class="chip on" data-f="all">All</button><button class="chip" data-f="draft">Drafts</button><button class="chip" data-f="opened">Opened</button></div>
    <input id="lsearch" class="search" placeholder="⌕  Search by name…">
    <div id="llist">${letters.length ? letters.map(row).join('')
    : `<div class="card" style="text-align:center">${envelope('Nothing here yet')}
       <p class="sub" style="text-align:center">No letters yet. Your first one takes a few minutes.</p></div>`}</div>
    <a class="btn" href="#/write">Write a letter</a>
    ${me.admin ? '<p class="note"><a href="#/admin">Admin: stats, accounts &amp; reports</a></p>' : ''}
    <p class="note"><a href="#/privacy">Privacy</a> · <a href="#" id="delacct">Delete account</a> · <a href="#" id="out">Log out</a></p></div>`;
  const applyFilter=()=>{const f=document.querySelector('.chip.on')?.dataset.f||'all',q=($('#lsearch')?.value||'').toLowerCase();
    document.querySelectorAll('.letter-card').forEach(c=>{c.style.display=((f==='all'||c.dataset.status===f)&&c.dataset.name.includes(q))?'':'none';});};
  document.querySelectorAll('.chip').forEach(c=>c.onclick=()=>{document.querySelectorAll('.chip').forEach(x=>x.classList.toggle('on',x===c));applyFilter();});
  if($('#lsearch'))$('#lsearch').oninput=applyFilter;
  app.insertAdjacentHTML('beforeend',nav('letters'));document.querySelectorAll('.letter-card').forEach(c => c.onclick = () => location.hash = '#/edit/' + c.dataset.id);
  $('#out').onclick = async () => { await api('auth/logout', { method: 'POST' }); me = null; location.hash = '#/'; };
  $('#delacct').onclick = async e => { e.preventDefault();
    if (prompt('This deletes your account and every letter. Type DELETE to confirm.') === 'DELETE') {
      await api('auth/delete-account', { method: 'POST', body: { confirm: 'DELETE' } }); me = null; location.hash = '#/'; } };
}

/* C4–C9 editor (visitor draft in localStorage until saved) */
async function editor(letterId) {
  let letter = null, step = 0;
  if (letterId) {
    if (!me) return location.hash = '#/auth';
    skeleton('editor');
    try { letter = (await api('letters/' + encodeURIComponent(letterId))).letter; }
    catch (e) { if (e.status === 404) return location.hash = '#/dashboard'; throw e; }
  } else {
    letter = JSON.parse(localStorage.getItem('draft') || 'null') ||
      { recipient:'', nicknames:[], greeting:'', body:'', signature:'', photos:[] };
    const directName = sessionStorage.getItem('direct-name');
    if (directName && !letter.recipient) letter.recipient = directName;
  }
  const directPreset = sessionStorage.getItem('direct-to') || '';
  const steps = ['Recipient', 'Write', 'Photos', 'Preview', 'Publish'];
  let saveTimer;
  const collect = () => {
    if (letter.photos) letter.photos.forEach(ph => {
      const cap = document.querySelector(`[data-cap="${ph.id}"]`);
      const note = document.querySelector(`[data-note="${ph.id}"]`);
      if (cap) ph.caption = cap.value;
      if (note) ph.note = note.value;
    });
    if ($('#recipient')) letter.recipient = $('#recipient').value;
    if ($('#nicknames')) letter.nicknames = $('#nicknames').value.split(',').map(s=>s.trim()).filter(Boolean);
    if ($('#greeting')) letter.greeting = $('#greeting').value;
    if ($('#body')) letter.body = $('#body').value;
    if ($('#signature')) letter.signature = $('#signature').value;
    if ($('#reply-enabled')) letter.replyEnabled = $('#reply-enabled').checked;
  };
  // Serialize every editor mutation (autosave, explicit save, photo ops,
  // publish) on one chain. Saves used to run concurrently: a slow autosave
  // PUT holding the pre-correction text could land after the correction +
  // republish and silently revert the letter, so recipients kept seeing the
  // first published version. Now writes land in order, publish waits for
  // the queue, and the server rejects stale revisions (baseRev) outright.
  let chain = Promise.resolve();
  const enqueue = fn => { const run = chain.then(fn); chain = run.then(() => {}, () => {}); return run; };
  const EDITABLE = ['recipient','nicknames','greeting','body','signature','openingStyle','replyEnabled','senderName'];
  async function doSave(showMsg = true) {
    collect();
    if (!me) { localStorage.setItem('draft', JSON.stringify(letter)); return; }
    const snapshot = JSON.parse(JSON.stringify(letter));
    const body = { ...letter, baseRev: letter.rev || 0 }; delete body.hasPin;
    let d;
    try {
      d = letter.id ? await api('letters/' + letter.id, { method: 'PUT', body })
                    : await api('letters', { method: 'POST', body });
    } catch (e) {
      if (e.code === 'STALE_LETTER' && e.data && e.data.letter) {
        letter = e.data.letter; draw(); // show the newest version, never revert it
        if ($('#saved')) $('#saved').textContent = 'Updated elsewhere — refreshed to the latest version.';
      }
      throw e;
    }
    // Preserve edits typed while this save was in flight (they differ from
    // the snapshot); the queued follow-up save persists them next.
    const merged = { ...d.letter };
    for (const k of EDITABLE)
      if (JSON.stringify(letter[k]) !== JSON.stringify(snapshot[k])) merged[k] = letter[k];
    const serverPhotos = d.letter.photos || [];
    const localById = Object.fromEntries((letter.photos || []).map(p => [p.id, p]));
    merged.photos = serverPhotos.map(p => localById[p.id]
      ? { ...p, caption: localById[p.id].caption, note: localById[p.id].note } : p);
    letter = merged; localStorage.removeItem('draft');
    if (showMsg && $('#saved')) $('#saved').textContent = '✓ Saved · now';
  }
  let saveQueued = null;
  function save(showMsg = true) {
    collect(); // capture the DOM now, before any step change
    if (saveQueued) return saveQueued; // queued save collects latest at run time
    saveQueued = enqueue(async () => { saveQueued = null; await doSave(showMsg); });
    return saveQueued;
  }
  const autosave = () => { collect();
    if (!me) localStorage.setItem('draft', JSON.stringify(letter));
    clearTimeout(saveTimer); saveTimer = setTimeout(() => save().catch(()=>{}), 900);
    if ($('#saved')) $('#saved').textContent = 'Saving…'; };

  function draw() {
    const titles=['Create letter','Write your letter','Photos & notes','Preview as recipient','Publish & share'];
    const head = `${homeBtn(me?'#/home':'#/')}<h2 class="page-title">${titles[step]}</h2>
      <p class="sub">${['Pick who it is for — add magic below','Dear words, in your voice','Optional Polaroids with notes','Exactly what they will open','One private link, sealed'][step]}</p>
      <p class="eyebrow" style="margin-top:14px">Step ${step+1} of 5 · ${steps[step]}</p>
      <div class="progress">${steps.map((_,i)=>`<i class="${i<=step?'on':''}"></i>`).join('')}</div>`;
    let bodyHtml = '';
    if (step === 0) bodyHtml = `<h2>Who is it for?</h2>
      ${directPreset ? `<div class="card"><strong>Sending to @${esc(directPreset)}</strong><p class="sub">Finish the letter, then on Publish &amp; share tap “Send to inbox”. Anonymous option is there too.</p></div>` : ''}
      <div class="card">
      <label>Their name</label><input id="recipient" value="${esc(letter.recipient)}" placeholder="e.g. Amara">
      <label>Nicknames they might type (comma separated)</label>
      <input id="nicknames" value="${esc((letter.nicknames||[]).join(', '))}" placeholder="e.g. Ama, Amara O.">
      <p class="note">Checked on the server. Capitals and extra spaces are ignored.</p>
      <label>Opening style</label>${stylePicker(letter.openingStyle||'wax','data-style')}
      </div><h3 class="sec-title">Make it special</h3>
      <label class="special-row"><span>↩</span><span class="lc-main"><strong>Reply enabled</strong><span class="lc-meta">They can write back to you — same link, lands in your inbox</span></span>
      <input type="checkbox" class="switch" id="reply-enabled" ${letter.replyEnabled===false?'':'checked'}></label>
      <div class="special-row"><span>▦</span><span class="lc-main"><strong>Opening style</strong><span class="lc-meta">Preview above — tap a style to see it open</span></span></div>`;
    if (step === 1) bodyHtml = `<h2>Write your letter</h2><p class="note" id="saved">${me?'✓ Saved':'Draft saved on this device'}</p>
      <div class="card ai-card"><strong>✦ Draft with AI</strong>
      <p class="note" style="text-align:left">Tell us who it is for and we will draft it. You can edit every word.
      Only the details you enter here are sent to the AI service to create the draft.</p>
      <label>Their name</label><input id="ai-name" value="${esc(letter.recipient||'')}" placeholder="e.g. Amara">
      <label>Relationship</label><select id="ai-rel">
        <option value="friend">Friend</option><option value="sibling">Sibling</option>
        <option value="family member">Family member</option>
        <option value="work mate">Work mate</option><option value="school friend">School friend</option>
        <option value="colleague">Colleague</option><option value="mentor">Mentor</option>
        <option value="lover">Lover</option><option value="custom">Custom…</option></select>
      <div id="ai-custom-wrap" hidden><label>Your relationship</label>
      <input id="ai-custom-rel" maxlength="60" placeholder="e.g. cousin, neighbour, godmother">
      <p class="note" style="text-align:left">2–60 characters.</p></div>
      <label>Tone — pick up to 4</label>
      <div class="chips tone-chips" id="ai-tones" role="group" aria-label="Tone, pick up to four">
        ${[['warm','Warm'],['grateful','Grateful'],['thankful','Thankful'],['playful','Playful'],['funny','Funny'],['witty','Witty'],['flirty','Flirty'],['romantic','Romantic'],['intimate','Intimate'],['passionate','Passionate'],['heartfelt','Heartfelt'],['sincere','Sincere'],['gentle','Gentle'],['calm','Calm'],['friendly','Friendly'],['casual','Casual'],['joyful','Joyful'],['celebratory','Celebratory'],['hopeful','Hopeful'],['encouraging','Encouraging'],['inspirational','Inspirational'],['bold','Bold'],['poetic','Poetic'],['nostalgic','Nostalgic'],['reflective','Reflective'],['apologetic','Apologetic'],['respectful','Respectful'],['semi-formal','Semi-formal'],['professional','Professional'],['formal','Formal']]
          .map(([v,l],i)=>`<button type="button" class="chip tone-chip${i===0?' on':''}" data-tone="${v}" aria-pressed="${i===0}">${l}</button>`).join('')}
      </div>
      <p class="note" style="text-align:left">Blend a few if you like — playful + grateful, or romantic with a playful edge. Up to 4.</p>
      <label>A memory or detail to include (optional)</label>
      <input id="ai-memories" placeholder="e.g. the day you helped me move">
      <label>Your name for the signature (optional)</label><input id="ai-sender" placeholder="e.g. Hussein">
      <p class="err" id="ai-err"></p><p class="note" id="ai-note"></p>
      <button class="btn ghost" id="ai-go" type="button">Draft my letter with AI</button></div>
      <div class="card"><label>Greeting</label><input id="greeting" value="${esc(letter.greeting)}" placeholder="Dearest Amara,">
      <label>Your letter</label><textarea id="body" rows="12" placeholder="Some years leave quietly…">${esc(letter.body)}</textarea>
      <label>Signature</label><input id="signature" value="${esc(letter.signature)}" placeholder="With all my love, — H.">
      <p class="note" id="words"></p></div>`;
    if (step === 2) bodyHtml = `<h2>Photos &amp; notes</h2><p class="sub"><strong>Photos are optional.</strong> Add 0 to 5 Polaroids — you can continue with none, one, or any number up to five.</p>
      ${(letter.photos||[]).some(p=>!p.path)?'<p class="note">Pictures from the last opening were erased 24 hours after it was opened. The letter and notes stay. Add fresh pictures any time.</p>':''}
      <div id="photos">${(letter.photos||[]).filter(p=>p.path).map((p,i)=>`<div class="photo-row">
        <img loading="lazy" decoding="async" class="thumb" src="/api/photo-owner?letter=${letter.id}&photo=${p.id}" alt="">
        <div style="flex:1"><input data-cap="${p.id}" value="${esc(p.caption)}" placeholder="Caption">
        <input data-note="${p.id}" value="${esc(p.note)}" placeholder="Note on the back"></div>
        <button class="icon-btn" data-up="${i}">↑</button><button class="icon-btn" data-down="${i}">↓</button>
        <button class="icon-btn" data-del="${p.id}">×</button></div>`).join('')}</div>
      ${!me ? '<p class="note">Photos are optional. Sign up to add photos — or continue without any; your words are saved on this device.</p>' :
        (letter.photos||[]).length < 5 ? `<div class="card" style="text-align:center">
        <label class="btn ghost" for="file">Add a photo — optional (${(letter.photos||[]).length} of 5)</label>
        <input id="file" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif" multiple hidden>
        <p class="note">JPG, PNG, WebP, GIF or iPhone HEIC. Large photos are resized and converted to WebP automatically for fast loading. You can pick more than one.</p><p class="note" id="pstatus"></p>
        <div class="bar" id="barwrap" hidden><i id="bar"></i></div><p class="err" id="perr"></p></div>` : '<p class="note">Five photos added — that is the full board.</p>'}`;
    if (step === 3) bodyHtml = `<h2>Preview as recipient</h2>${envelope('For ' + (letter.recipient||'…'))}
      <div class="paper"><div class="greet">${esc(letter.greeting)}</div>\n${esc(letter.body)}\n<div class="sig">${esc(letter.signature)}</div></div>
      ${(letter.photos||[]).some(p=>p.path) ? `<div class="board">${(letter.photos||[]).filter(p=>p.path).map(p=>`<figure class="polaroid">
        <img src="/api/photo-owner?letter=${letter.id}&photo=${p.id}" alt=""><figcaption>${esc(p.caption)}</figcaption></figure>`).join('')}</div>`
        : '<p class="note">No photos added — that is fine. You can still publish this letter.</p>'}`;
    if (step === 4) bodyHtml = `<h2>Publish &amp; share</h2><div class="card" style="text-align:center">
      ${envelope('Sealed and ready')}
      <p class="sub">One private, unguessable link. Only ${esc(letter.recipient||'they')} can open it with their name.</p>
      <p class="err" id="err"></p><div id="linkbox"></div>
      <label style="text-align:left">Link expiry</label>
      <select id="link-expiry">
        <option value="0" ${!letter.linkExpiresAt?'selected':''}>Never expires</option>
        <option value="7">Expires in 7 days</option>
        <option value="30">Expires in 30 days</option>
        <option value="90">Expires in 90 days</option>
      </select>
      ${letter.linkExpiresAt?`<p class="note">Current link expires ${new Date(letter.linkExpiresAt).toLocaleDateString()}.</p>`:''}
      <button class="btn" id="publish">${letter.published?'Get a share link':'Publish letter'}</button>
      ${letter.published?'<button class="btn ghost" id="revoke-link" style="margin-top:10px">Revoke shared links</button>':''}
      <p class="note">They only need their name to open it. Revoking stops every link you have shared for this letter.</p></div>
      ${me?'<div id="plus-direct"></div>':''}
      ${letter.id ? '<button class="btn danger" id="delletter">Delete this letter</button>' : ''}`;
    app.innerHTML = `<div class="fade">${head}${bodyHtml}
      <div class="row editor-nav">
      ${step>0?'<button class="btn ghost" id="back">← Back</button>':''}
      ${step<4?`<button class="btn" id="next">${!me && step===3 ? 'Sign up to publish'
        : step===2 ? ((letter.photos||[]).length === 0 ? 'Skip photos — continue →'
          : `Continue with ${(letter.photos||[]).length} photo${(letter.photos||[]).length===1?'':'s'} →`)
        : 'Continue →'}</button>`:''}
      </div><p class="note"><a href="#/${me?'dashboard':''}">${me?'My letters':'Home'}</a></p></div>${me?nav('create'):''}`;
    app.querySelectorAll('input,textarea').forEach(el => el.oninput = autosave);
    if(step===4&&me&&$('#plus-direct')) loadPlus().then(x=>x.editorDirect($('#plus-direct'),{
      ensureSaved:async()=>{collect();await save(false);return letter;},
      onSent:l=>{if(l)letter={...letter,...l};}})).catch(()=>{});
    wireStylePicker('data-style',id=>{letter.openingStyle=id;autosave();});
    if ($('#words')) { const w=()=>$('#words').textContent = ($('#body').value.trim().split(/\s+/).filter(Boolean).length)+' words'; $('#body').addEventListener('input',w); w(); }
    if ($('#back')) $('#back').onclick = async () => { clearTimeout(saveTimer); await save(false).catch(()=>{}); step--; draw(); };
    if ($('#next')) $('#next').onclick = async () => {
      collect();
      if (step===0 && !letter.recipient.trim()) return alert('Add their name first.');
      if (step===1 && !letter.body.trim()) return alert('Write a little of the letter first.');
      if (!me && step===3) { localStorage.setItem('draft', JSON.stringify(letter)); return location.hash='#/auth'; }
      clearTimeout(saveTimer);
      try { await save(false); } catch(e) { return alert(e.message); }
      step++; draw(); scrollTo(0,0);
    };
    if ($('#ai-rel')) {
      const syncCustomRelationship = () => {
        const custom = $('#ai-rel').value === 'custom';
        $('#ai-custom-wrap').hidden = !custom;
        if (custom) $('#ai-custom-rel').focus();
      };
      $('#ai-rel').onchange = syncCustomRelationship;
      syncCustomRelationship();
    }
    document.querySelectorAll('.tone-chip').forEach(chip => chip.onclick = () => {
      const selected = document.querySelectorAll('.tone-chip.on');
      if (chip.classList.contains('on')) {
        if (selected.length === 1) { $('#ai-err').textContent = 'Pick at least one tone.'; return; }
        chip.classList.remove('on'); chip.setAttribute('aria-pressed','false');
      } else if (selected.length >= 4) {
        $('#ai-err').textContent = 'Pick up to 4 tones — tap one off first.';
        return;
      } else {
        chip.classList.add('on'); chip.setAttribute('aria-pressed','true');
      }
      $('#ai-err').textContent = '';
    });
    if ($('#ai-go')) $('#ai-go').onclick = async () => {
      const customRelationship = $('#ai-custom-rel')?.value.trim() || '';
      if ($('#ai-rel').value === 'custom' && (customRelationship.length < 2 || customRelationship.length > 60)) {
        $('#ai-err').textContent = 'Describe the relationship in 2–60 characters.';
        $('#ai-custom-rel').focus();
        return;
      }
      const btn = $('#ai-go'); btn.disabled = true; btn.textContent = 'Drafting…';
      $('#ai-err').textContent = ''; $('#ai-note').textContent = '';
      try {
        const d = await api('ai/draft', { method: 'POST', body: {
          name: $('#ai-name').value, relationship: $('#ai-rel').value, customRelationship,
          tones: [...document.querySelectorAll('.tone-chip.on')].map(c => c.dataset.tone),
          memories: $('#ai-memories').value, senderName: $('#ai-sender').value } });
        if (($('#body').value.trim() || $('#greeting').value.trim()) &&
            !confirm('Replace your current greeting, letter and signature with this draft?')) return;
        $('#greeting').value = d.greeting; $('#body').value = d.body; $('#signature').value = d.signature;
        if (!letter.recipient && $('#ai-name').value.trim()) letter.recipient = $('#ai-name').value.trim();
        $('#ai-note').textContent = d.notice || 'Draft ready — edit it to make it yours.';
        autosave();
        $('#greeting').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      } catch (e) { $('#ai-err').textContent = e.message; }
      finally { btn.disabled = false; btn.textContent = 'Draft my letter with AI'; }
    };
    if ($('#file')) $('#file').onchange = upload;
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => enqueue(async () => {
      letter = (await api(`letters/${letter.id}/photos/${b.dataset.del}`, {method:'DELETE'})).letter; draw(); }));
    const move = (i,d) => { const ps=[...letter.photos]; const j=i+d; if(j<0||j>=ps.length)return;
      [ps[i],ps[j]]=[ps[j],ps[i]];
      ps.forEach(p=>{ p.caption=document.querySelector(`[data-cap="${p.id}"]`).value;
                      p.note=document.querySelector(`[data-note="${p.id}"]`).value; });
      return enqueue(async () => {
        letter=(await api('letters/'+letter.id,{method:'PUT',body:{photos:ps,baseRev:letter.rev||0}})).letter; draw(); }); };
    document.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>move(+b.dataset.up,-1));
    document.querySelectorAll('[data-down]').forEach(b=>b.onclick=()=>move(+b.dataset.down,1));
    document.querySelectorAll('[data-cap],[data-note]').forEach(el=>el.onchange=()=>{
      const ps=letter.photos.map(p=>({id:p.id,
        caption:document.querySelector(`[data-cap="${p.id}"]`).value,
        note:document.querySelector(`[data-note="${p.id}"]`).value}));
      return enqueue(async () => {
        letter=(await api('letters/'+letter.id,{method:'PUT',body:{photos:ps,baseRev:letter.rev||0}})).letter; }); });
    if ($('#publish')) $('#publish').onclick = async () => {
      const btn = $('#publish'); btn.disabled = true;
      try { clearTimeout(saveTimer);
        // Wait for every queued save, then publish with the current editor
        // fields in the same request: correction + republish land atomically
        // and already-shared links serve the corrected letter.
        const { token, letter: published } = await enqueue(async () => {
          await doSave(false); collect();
          return api(`letters/${letter.id}/publish`, { method:'POST',
            body: { ...letter, baseRev: letter.rev || 0,
              expiresInDays: Number($('#link-expiry')?.value || 0) } });
        });
        letter = published;
        const link = location.origin + '/l/' + token;
        $('#linkbox').innerHTML = `<input id="link" readonly value="${link}">
          <div class="row"><button class="btn small" id="copy">Copy link</button>
          <a class="btn small ghost" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${encodeURIComponent('A letter arrived for you: '+link)}">WhatsApp</a>
          <a class="btn small ghost" href="sms:?&body=${encodeURIComponent('A letter arrived for you: '+link)}">Messages</a></div>
          ${navigator.share ? '<button class="btn small ghost" id="share" style="margin-top:10px">Share…</button>' : ''}
          <p class="note">Links you shared before keep working too.</p>`;
        $('#copy').onclick = async () => {
            try { await navigator.clipboard.writeText(link); }
            catch (e) { const i = $('#link'); i.focus(); i.select(); document.execCommand('copy'); }
            $('#copy').textContent='Copied ✓'; };
          if ($('#share')) $('#share').onclick = () => navigator.share({ title: 'A letter for you', text: 'A letter arrived for you:', url: link }).catch(()=>{});
      } catch(e) { if ($('#err')) $('#err').textContent = e.message; }
      finally { if (btn.isConnected) btn.disabled = false; }
    };
    if ($('#revoke-link')) $('#revoke-link').onclick = async () => {
      if (!confirm('Revoke every shared link for this letter? Anyone with an old link will no longer be able to open it.')) return;
      try { letter = (await api(`letters/${letter.id}/revoke-link`, { method:'POST', body:{} })).letter;
        if ($('#linkbox')) $('#linkbox').innerHTML = '<p class="note">Shared links revoked ✓ Publish again to get a fresh link.</p>';
        draw();
      } catch(e) { if ($('#err')) $('#err').textContent = e.message; } };
    if ($('#delletter')) $('#delletter').onclick = async () => {
      if (confirm('Delete this letter and its photos? The link will stop working.')) {
        await api('letters/'+letter.id,{method:'DELETE'}); location.hash='#/dashboard'; } };
  }
  async function preparePhoto(file) {
    const isHeic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name || '');
    if (!isHeic && !/^image\/(jpeg|png|webp|gif)$/.test(file.type || ''))
      throw new Error(`“${file.name}” is not a JPG, PNG, WebP, GIF or HEIC photo.`);
    if (file.size > 30 * 1024 * 1024)
      throw new Error(`“${file.name}” is over 30 MB. Choose a smaller photo or a screenshot of it.`);
    let blob = file;
    if (isHeic) {
      $('#pstatus').textContent = 'Converting iPhone HEIC photo…';
      try {
        if (!window.heic2any) await new Promise((res, rej) => {
          const sc = document.createElement('script'); sc.src = '/vendor/heic2any.min.js';
          sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
        const out = await window.heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
        blob = Array.isArray(out) ? out[0] : out;
      } catch (e) {
        // Safari may decode HEIC natively; fall through to canvas attempt.
        blob = file;
      }
    }
    // Keep small GIFs as-is (animation); compress everything else to max 1600px JPEG.
    if (blob.type === 'image/gif' && blob.size <= 4 * 1024 * 1024) return blob;
    $('#pstatus').textContent = 'Compressing photo for upload…';
    let bitmap;
    try { bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
    catch (e) {
      bitmap = await new Promise((res, rej) => {
        const img = new Image(); const url = URL.createObjectURL(blob);
        img.onload = () => { URL.revokeObjectURL(url); res(img); };
        img.onerror = () => { URL.revokeObjectURL(url); rej(new Error(
          isHeic ? 'This HEIC photo could not be converted here. Export/share it as JPG, then try again.'
                 : 'That photo could not be read. Try another copy or a screenshot.')); };
        img.src = url;
      });
    }
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const cx=canvas.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,canvas.width,canvas.height);cx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (bitmap.close) bitmap.close();
    // WebP first (much smaller -> faster upload + recipient load), JPEG fallback.
    const encode = type => new Promise(res => canvas.toBlob(res, type, 0.8));
    let out = await encode('image/webp');
    if (!out || out.type !== 'image/webp') out = await encode('image/jpeg');
    if (!out) throw new Error('Photo compression failed. Try again.');
    return out;
  }
  const blobToDataURL = blob => new Promise((res, rej) => {
    const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
  async function upload(e) {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    const fail = m => { if ($('#perr')) $('#perr').textContent = m; };
    collect();
    try {
      if (!letter.id) await save(false); // never upload to an unsaved letter
      if (!letter.id) throw new Error('Save the letter first, then add photos.');
    } catch (err) { return fail(err.message); }
    const room = 5 - (letter.photos || []).length;
    const picked = files.slice(0, room);
    if (files.length > room) fail(`Only ${room} more photo${room === 1 ? '' : 's'} can fit — extra photos were skipped.`);
    let done = 0;
    for (const file of picked) {
      try {
        const blob = await preparePhoto(file);
        const data = await blobToDataURL(blob);
        await enqueue(() => new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', `/api/letters/${letter.id}/photos`);
          xhr.setRequestHeader('Content-Type', 'application/json');
          if ($('#barwrap')) $('#barwrap').hidden = false;
          xhr.upload.onprogress = ev => { if (ev.lengthComputable && $('#bar')) {
            $('#bar').style.width = (ev.loaded / ev.total * 100) + '%';
            if ($('#pstatus')) $('#pstatus').textContent =
              `Uploading photo ${done + 1} of ${picked.length} — ${Math.round(ev.loaded / ev.total * 100)}%`; } };
          xhr.onload = () => { let d = {}; try { d = JSON.parse(xhr.responseText || '{}'); } catch (err) {}
            if (xhr.status === 200) { letter = d.letter; resolve(); }
            else { const e = new Error(d.error || 'Upload failed. Try again.');
              e.status = xhr.status; e.code = d.code;
              if (isUnavailable(e)) showInlineError(() => location.reload(), e.message);
              reject(e); } };
          xhr.onerror = () => { const e = new Error('Connection problem. Check your internet and try again.');
            e.status = 0; e.code = 'NETWORK'; reject(e); };
          xhr.ontimeout = () => reject(new Error('Upload timed out. Retry on a stronger connection.'));
          xhr.timeout = 120000;
          xhr.send(JSON.stringify({ data }));
        }));
        done++;
      } catch (err) { fail(err.message); break; }
    }
    if (done) draw();
    else if ($('#pstatus')) $('#pstatus').textContent = '';
  }
  draw();
}

function resetPassword(token) {
  app.innerHTML = `<div class="fade"><p class="eyebrow">Your letters</p>
    <h2>Set a new password</h2>
    <div class="card"><label>New password</label>
    <input id="newpass" type="password" autocomplete="new-password">
    <p class="err" id="err"></p>
    <button class="btn" id="go">Save new password</button>
    <p class="note">This signs out every other session.</p></div>
    ${contactDeveloper()}<p class="copyright">© Iconic Kreation 2026</p></div>`;
  $('#go').onclick = async () => {
    try { await api('auth/reset-password', { method:'POST',
        body:{ token, newPassword: $('#newpass').value } });
      location.hash = '#/dashboard'; location.reload();
    } catch (e) { $('#err').textContent = e.message; } };
}

/* C10 privacy */
function privacy() {
  app.innerHTML = `<div class="fade"><p class="eyebrow">Privacy</p><h2>Your letters stay yours</h2>
  ${[['Only you','Each account can reach only its own letters and photos. This is enforced on the server for every request.'],
     ['Private photos','Photos are stored privately. Recipients see them through signed links that expire after one hour, issued only after the name check passes. Pictures are erased from storage 24 hours after a letter is first opened; the letter text and picture notes stay.'],
     ['Usernames & direct letters','If you claim a username, people can search for it (unless your profile is private) and send letters to your inbox. You control direct and anonymous letters in Profile, and can block or report senders. Anonymous senders stay hidden from you; we keep their account internally only to enforce blocks, reports and rate limits.'],
     ['Name check','The recipient name is checked on the server before any letter content is sent, and repeated wrong tries lock the letter for a while.'],
     ['Unguessable links','Every published letter gets a long random link. Anyone with the link still needs the recipient name.'],
     ['AI drafting','If you use Draft with AI, only the name, relationship, tones and details you type in that box are sent to Google Gemini to create the draft. Do not add anything you would not want processed by an AI service. Drafts are editable and are only saved when you save the letter.'],
     ['Reports','Recipients can report a letter. Reports go to the admin for review.'],
     ['Admin & support','For support and abuse prevention, the admin can see account details: your name (if you gave one), email, when you joined, when you were last active, and how many letters you have created, published and had opened. The admin view never shows your letter content, who your letters are for, or any password. Location totals (below) are aggregate only and are never shown next to your name or email.'],
     ['Analytics & locations','We count visits in aggregate to see if the site is being used: Vercel Web Analytics (privacy-friendly, no cookies, no cross-site tracking) plus our own counter that stores only a daily visit total. We also count approximate location — country, region and city from Vercel\'s network headers — as aggregate totals for visitors and new accounts, so the admin can see which places people write from. Your IP address and precise location are never stored, and location counts are not tied to your account, email or letters.'],
     ['Push notifications','Only if you turn them on in Profile: your browser gives us a push subscription for that device, used solely to notify you when a direct letter arrives. The notification never contains letter content. Turn it off any time in Profile; subscriptions are deleted with your account.'],
     ['Deletion','Delete a letter or your whole account any time — photos, links, replies, reports and business campaigns are removed with it.'],
     ['Link control','You can revoke every shared link for a letter, or set a link to expire after 7, 30 or 90 days, from the Publish step.']]
    .map(([t,b])=>`<div class="card"><strong>${t}</strong><p class="sub" style="text-align:left">${b}</p></div>`).join('')}
  <a class="btn ghost" href="#/">Back</a></div>${me?nav('profile'):''}`;
}

/* admin stats + accounts + reports (counts and account details only,
   never letter content, recipient or password) */
async function admin(forceRefresh, page = 1, priorAccounts = []) {
  const seq = routeSeq;
  if (!forceRefresh && page === 1) skeleton('grid','profile');
  const scrollY = window.scrollY;
  try {
    const overview = await api(
      `admin/overview?page=${page}&pageSize=100${forceRefresh ? '&refresh=1' : ''}`);
    const { stats, reports } = overview;
    const accounts = priorAccounts.concat(overview.accounts || []);
    const pagination = overview.pagination ||
      { page: 1, total: accounts.length, hasMore: false };
    if (seq !== routeSeq) return;
    const fmtDate = t => t ? new Date(t).toLocaleDateString(undefined,
      { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
    const card = (label, value) => `<div class="card" style="flex:1 1 40%;text-align:center">
      <strong style="font-size:28px">${value}</strong><p class="note">${label}</p></div>`;
    app.innerHTML = `<div class="fade"><p class="eyebrow">Admin</p><h2>Site stats</h2>
      <div style="display:flex;flex-wrap:wrap;gap:10px">
      ${card('Visits (total)', stats.visits)}${card('Visits today', stats.visitsToday)}
      ${card('Accounts', stats.users)}${card('Letters', stats.letters)}
      ${card('Drafts', stats.draft)}${card('Published, unopened', stats.published)}
      ${card('Opened', stats.opened)}${card('Photos', stats.photos)}
      ${card('Reports', stats.reports)}</div>
      ${stats.visitsLast7Days.length ? `<div class="card"><strong>Visits by day</strong>
        ${stats.visitsLast7Days.map(d => `<p class="sub" style="text-align:left">${esc(d.day)} — ${d.count}</p>`).join('')}</div>` : ''}
      ${(() => { const L = stats.locations || {}; const since = (L.visitors && L.visitors.since) || (L.accounts && L.accounts.since);
        const countryName = c => { try { return c === 'Unknown' ? c : `${new Intl.DisplayNames(['en'],{type:'region'}).of(c)} (${c})`; } catch(e) { return c; } };
        const rows = (list, fmt) => list && list.length
          ? list.map(x => `<p class="sub" style="text-align:left">${esc(fmt ? fmt(x.name) : x.name)} — ${x.count}</p>`).join('')
          : '<p class="sub" style="text-align:left">No data yet.</p>';
        const block = (title, d) => `<div class="card"><strong>${title} (${(d && d.total) || 0})</strong>
          <p class="note" style="text-align:left">Top countries</p>${rows(d && d.countries, countryName)}
          <p class="note" style="text-align:left">Top cities</p>${rows(d && d.cities)}
          <p class="note" style="text-align:left">Top regions</p>${rows(d && d.regions)}</div>`;
        return `<h2>Locations</h2>
        <p class="note" style="text-align:left">Approximate country/region/city, aggregate counts only —
        no IP addresses, never tied to an account or email.${since ? ` Counting since ${fmtDate(since)}; earlier visits and accounts cannot be backfilled.` : ' Counting starts with the next visit or signup.'}</p>
        ${block('Visitors by location', L.visitors)}${block('Accounts by location', L.accounts)}`; })()}
      <p class="note">Pageviews/referrers: Vercel dashboard → end-of-year-letters → Analytics.</p>
      <h2>Accounts (${pagination.total})</h2>
      <button class="btn" id="downloadAccountsCsv" ${pagination.total ? '' : 'disabled'}>Download CSV</button>
      <button class="btn ghost" id="refreshAdmin">Refresh</button>
      <p class="note">Name, email, joined, last active and letter counts only.</p>
      ${accounts.length ? accounts.map(a => `<div class="card">
        <strong>${a.name ? esc(a.name) : esc(a.email.split('@')[0]) + ' <span class="note">(no name given)</span>'}</strong><br>
        <span class="sub" style="text-align:left">${esc(a.email)}</span>
        <p class="note">Joined ${fmtDate(a.joinedAt)} · Last active ${fmtDate(a.lastActiveAt)}<br>
        ${a.letters} letter${a.letters === 1 ? '' : 's'} · ${a.published} published · ${a.opened} opened</p></div>`).join('')
        : '<p class="sub">No accounts yet.</p>'}
      ${pagination.hasMore ? `<button class="btn ghost" id="loadMoreAccounts">Load more accounts (${accounts.length} of ${pagination.total})</button>` : ''}
      <p class="note">Account names/emails are visible to the admin only, for support and abuse
      prevention. Letter content and recipients are never shown here.</p>
      <h2>Reports</h2>${reports.length ? reports.map(r=>`<div class="card">
      <strong>${new Date(r.createdAt).toLocaleString()}</strong><p>${esc(r.reason)}</p>
      <p class="note">Letter ${esc(r.letterId)}</p></div>`).join('') : '<p class="sub">No reports. 🎉</p>'}
      <a class="btn ghost" href="#/dashboard">Back</a></div>`;
    if (page > 1) window.scrollTo(0, scrollY);
    if (overview.stale && !forceRefresh && page === 1)
      setTimeout(() => { if (seq === routeSeq) admin(true).catch(() => {}); }, 300);
    const refreshBtn = document.getElementById('refreshAdmin');
    if (refreshBtn) refreshBtn.onclick = () => admin(true).catch(() => {});
    const moreBtn = document.getElementById('loadMoreAccounts');
    if (moreBtn) moreBtn.onclick = () => {
      moreBtn.disabled = true; moreBtn.textContent = 'Loading…';
      admin(false, pagination.page + 1, accounts).catch(() => {});
    };
    const csvBtn = document.getElementById('downloadAccountsCsv');
    if (csvBtn) csvBtn.onclick = async () => {
      // CSV always exports every account: fetch all summary pages.
      let allAccounts = accounts;
      if (pagination.hasMore) {
        csvBtn.disabled = true; csvBtn.textContent = 'Preparing CSV…';
        try {
          allAccounts = [];
          let p = 1, more = true;
          while (more) {
            const o = await api(`admin/overview?page=${p}&pageSize=500`);
            allAccounts = allAccounts.concat(o.accounts || []);
            more = !!(o.pagination && o.pagination.hasMore); p++;
          }
        } catch (e) { allAccounts = accounts; }
        csvBtn.disabled = false; csvBtn.textContent = 'Download CSV';
      }
      // Client-side from the admin-gated accounts data above: no letter
      // content, recipient or PIN ever reaches this export.
      const cell = v => {
        let s = v == null ? '' : String(v);
        if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // spreadsheet formula guard
        return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      };
      const iso = t => t ? new Date(t).toISOString() : '';
      const rows = [['Name','Email','Joined','Last active','Letters total','Letters published','Letters opened'],
        ...allAccounts.map(a => [a.name || '', a.email, iso(a.joinedAt), iso(a.lastActiveAt),
          a.letters, a.published, a.opened])];
      const csv = '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      const d = new Date();
      const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      a.href = url; a.download = `letters-accounts-${stamp}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
  } catch(e) { app.innerHTML = `<p class="err">${esc(e.message)}</p><a class="btn ghost" href="#/">Home</a>`; }
}

/* R1–R7 recipient */
async function recipient(token) {
  token = cleanToken(token);
  if (!token || token.length < 20) {
    app.innerHTML = `<div class="fade"><p class="eyebrow">A letter for you</p>
      <h2>This link looks incomplete</h2>
      <p class="sub">Part of the personal link may have been cut off when it was shared.
      Ask the sender to copy the full link and send it again — do not type it by hand.</p>
      <a class="btn" href="#/write">Write your own letter</a></div>`; return;
  }
  recipientShell();
  let meta;
  try { meta = await api('open/' + encodeURIComponent(token), { retry: () => recipient(token) }); }
  catch(e) {
    document.querySelector('.inline-error')?.remove();
    // Inline error page for every failure (old links included) — no popup.
    // Only a healthy lookup that truly has no such token reaches not-found.
    app.innerHTML = `<div class="fade"><p class="eyebrow">A letter for you</p>
    <h2>${e.code==='OLD_LETTER_UNAVAILABLE'?'This link no longer works':e.code==='LINK_EXPIRED'?'This link has expired':e.code==='LINK_REVOKED'?'This link was revoked':isUnavailable(e)?'Something went wrong':'We could not find this letter'}</h2><p class="sub">${esc(e.message)}</p>
    <p class="note">If the sender just shared it, ask them to resend the complete link from the Publish screen.</p>
    <button class="btn ghost" onclick="location.reload()">Try again</button>
    <a class="btn" href="#/write" style="margin-top:10px">Write your own letter</a></div>`; return; }
  app.innerHTML = `<div class="fade"><p class="eyebrow">A letter for you</p>
    <h1>Something arrived in the post.</h1>
    <p class="sub">Enter your name to break the seal.</p>
    ${envelope(meta.business?meta.business.name:'Sealed',meta.openingStyle||'wax')}
    ${meta.business?`<p class="note" style="color:${esc(meta.business.brandColor)}">From ${esc(meta.business.name)}</p>`:''}
    <label>Your name</label><input id="rname" autocomplete="name" placeholder="Your name">
    <p class="err" id="err"></p>
    <button class="btn" id="open">Open my letter</button>
    <p class="note">Private · only opened with your name.</p></div>`;
  const attemptOpen = async () => {
    const name = $('#rname').value;
    $('#open').disabled = true;
    try {
      window._replyCreds={name}; const data = await api('open/' + encodeURIComponent(token), { method:'POST',
        body: { name }, retry: attemptOpen });
      const env = $('#env'); env.parentElement.classList.add('opening');
      setTimeout(() => showLetter(token, data), reduced ? 60 : 2500); // R3: crack → flap → letter out
    } catch(e) {
      $('#open').disabled = false;
      document.querySelector('.inline-error')?.remove();
      // R2 shake + friendly retry (wrong name, lockout, true not-found)
      const env = $('#env'); env.classList.remove('shake'); void env.offsetWidth; env.classList.add('shake');
      $('#err').textContent = e.message;
    }
  };
  $('#open').onclick = attemptOpen;
}
function showLetter(token, d) { // R4
  app.innerHTML = `<div class="fade">${homeBtn()}<h2 class="page-title">A letter for you</h2>
    <p class="sub">For ${esc(d.recipient)} · December 2026</p>
    <div class="paper paper-${d.openingStyle||'wax'}"><div class="greet">${esc(d.greeting)}</div>\n${esc(d.body)}\n<div class="sig">${esc(d.signature)}</div></div>
    ${d.photos.length ? '<button class="btn" id="photos" style="margin-top:18px">Open the memory book →</button>'
                      : '<button class="btn" id="done" style="margin-top:18px">Seal it back</button>'}
    ${d.photoState==='available'&&d.photosExpireAt?`<p class="note">Pictures erase ${new Date(d.photosExpireAt).toLocaleString()} — 24 hours after opening. The letter and notes stay.</p>`:''}
    ${d.photoState==='erased'?'<p class="note">Pictures were erased 24 hours after opening. The letter and notes stay in the memory book.</p>':''}
    <div id="mb-root"></div></div>`;
  const go = () => d.photos.length ? openMemoryBook(token, d) : showEnd(token, d);
  ($('#photos') || $('#done')).onclick = go;
  if(d.replyEnabled!==false){const b=document.createElement('button');b.className='btn ghost';b.style.marginTop='10px';
   b.textContent='Reply with a letter ↩';b.onclick=()=>replyComposer(token,d);app.querySelector('.fade').appendChild(b);
   const n=document.createElement('p');n.className='reply-note';n.innerHTML='↩ Replies are open — write back on this same link, no new link needed. Your reply lands in their inbox.';app.querySelector('.fade').appendChild(n);}
}
async function openMemoryBook(token, d) {
  try {
    const MB = await loadBook();
    const root = $('#mb-root');
    if (!root) return showBoard(token, d);
    root.innerHTML = '';
    const book = MB.mount(root, d, { onReply: () => replyComposer(token, d) });
    if (book) { book.open(); return; }
    showBoard(token, d);
  } catch (e) { showBoard(token, d); } // board remains the fallback
}
function showBoard(token, d) { // R5 + R6 fallback
  app.innerHTML = `<div class="fade">${homeBtn()}<p class="eyebrow">The photo board</p><h2>Tap a photo to flip it</h2>
    <div class="board">${d.photos.map((p,i)=>`<figure class="polaroid" data-i="${i}" style="animation-delay:${i*120}ms">
      ${p.url?`<img src="${p.url}" alt="" loading="lazy" decoding="async">`:'<div class="photo-expired-note">Pictures expired</div>'}<figcaption>${esc(p.caption)}</figcaption></figure>`).join('')}</div>
    <button class="btn" id="done">Seal it back</button></div>`;
  document.querySelectorAll('.polaroid').forEach(el => el.onclick = () => flipPhoto(token, d, +el.dataset.i));
  $('#done').onclick = () => showEnd(token, d);
}
function flipPhoto(token, d, i) {
  const p = d.photos[i];
  app.innerHTML = `<div class="fade"><div class="flip" id="flip"><div class="flip-inner">
    <div class="face">${p.url?`<img src="${p.url}" alt="" loading="lazy" decoding="async">`:'<p class="sig" style="text-align:center">Pictures expired — erased 24 hours after opening.</p>'}<p class="sig" style="text-align:center">${esc(p.caption)}</p></div>
    <div class="face back">${esc(p.note || '—')}</div></div></div>
    <p class="dots">${d.photos.map((_,j)=>j===i?'●':'○').join('')}</p>
    <p class="note">Tap the photo to flip</p>
    <div class="row"><button class="btn ghost" id="board">← Board</button>
    ${i+1<d.photos.length?'<button class="btn" id="nextp">Next photo</button>':'<button class="btn" id="done">Seal it back</button>'}</div></div>`;
  $('#flip').onclick = () => $('#flip').classList.toggle('flipped');
  $('#board').onclick = () => showBoard(token, d);
  if ($('#nextp')) $('#nextp').onclick = () => flipPhoto(token, d, i+1);
  if ($('#done')) $('#done').onclick = () => showEnd(token, d);
}
function showEnd(token, d) { // R7
  app.innerHTML = `<div class="fade">${homeBtn()}<p class="eyebrow">Sealed again</p><h2>Kept somewhere safe.</h2>
    ${envelope('For ' + d.recipient)}
    <button class="btn" id="replay">Replay</button>
    <a class="btn ghost" href="#/write" style="margin-top:10px">Write your own letter</a>
    <p class="note"><a href="#" id="report">Report this letter</a></p></div>`;
  $('#replay').onclick = () => showLetter(token, d);
  $('#report').onclick = async e => { e.preventDefault();
    const reason = prompt('Tell the admin what is wrong with this letter:');
    if (reason) { await api(`open/${encodeURIComponent(token)}/report`, { method:'POST', body:{ reason } });
      alert('Thank you — the report was sent to the admin.'); } };
}

function replyComposer(token,d){
 app.innerHTML=`<div class="fade"><p class="eyebrow">Reply</p><h2>Reply to ${esc(d.senderName||'them')}</h2>
 <p class="sub">Same thread · lands in their inbox. No new link needed.</p>
 <div class="card"><label>Greeting</label><input id="rp-greet" value="Dear ${esc(d.senderName||'friend')},">
 <label>Your reply</label><textarea id="rp-body" rows="10" placeholder="Thank you for your letter…"></textarea>
 <label>Signature</label><input id="rp-sig" value="With love, ${esc(d.recipient)}">
 <p class="err" id="rp-err"></p><button class="btn" id="rp-send">Seal reply ✦</button>
 <button class="btn ghost" id="rp-back" style="margin-top:10px">← Back to letter</button></div></div>`;
 $('#rp-back').onclick=()=>showLetter(token,d);
 $('#rp-send').onclick=async()=>{try{const c=window._replyCreds||{name:d.recipient};
  await api('open/'+encodeURIComponent(token)+'/reply',{method:'POST',body:{name:c.name,
   greeting:$('#rp-greet').value,body:$('#rp-body').value,signature:$('#rp-sig').value}});
  app.innerHTML=`<div class="fade"><p class="eyebrow">Reply sealed</p><h2>Your reply is on its way.</h2>
  ${envelope('For '+(d.senderName||'them'),d.openingStyle||'wax')}
  <p class="sub">It has landed in their inbox, right under their letter.</p>
  <button class="btn" id="rp-done">Back to letter</button></div>`;
  $('#rp-done').onclick=()=>showLetter(token,d);
 }catch(e){$('#rp-err').textContent=e.message;}};
}

/* ===== App update: bottom nav, inbox, business, guide, opening styles ===== */
const NAV_ICON={
 home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 11 8-7 8 7"/><path d="M6 9.5V20h12V9.5"/></svg>',
 letters:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14l2 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z"/></svg>',
 create:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
 business:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7.5" width="18" height="12" rx="2.5"/><path d="M9 7.5V6a3 3 0 0 1 6 0v1.5M3 13h18M10 13v1.5h4V13"/></svg>',
 bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/></svg>'};
const NAV=[['home','Home','#/home'],['letters','Letters','#/dashboard'],['create','Create','#/write'],['business','Business','#/business'],['profile','Profile','#/profile']];
NAV_ICON.profile='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5"/></svg>';
function nav(active){ if(!me||isRecipientRoute())return '';
 return `<nav class="dock" aria-label="Primary"><div class="nav-main">
  <span class="nav-indicator" aria-hidden="true"></span>
  ${NAV.map(([k,l,h])=>k==='create'
    ?`<a class="nav-create ${k===active?'on':''}" href="${h}" aria-label="Create a letter" ${k===active?'aria-current="page"':''}><span class="nav-plus" aria-hidden="true">+</span></a>`
    :`<a class="${k===active?'on':''}" href="${h}" ${k===active?'aria-current="page"':''}>${NAV_ICON[k]}<span>${l}</span></a>`).join('')}
  </div></nav>`;}
function shell(active,html){app.innerHTML=`<div class="fade">${html}</div>${nav(active)}`;
 const g=$('#guide-link'); if(g)g.onclick=e=>{e.preventDefault();startGuide(0);};}
async function home(){
 if(!me){landing();return;}
 const seq=routeSeq;
 skeleton('home','home');
 const [{letters},{unread}]=await Promise.all([api('letters'),api('notifications').catch(()=>({unread:0}))]); // inbox scan (all letters+replies) was only for this dot
 if(seq!==routeSeq)return;
 shell('home',`<div class="home-cols"><div class="home-main">
 <p class="eyebrow">${dateEyebrow()}</p>
 <h1 class="page-h">Some words<br>deserve a letter.</h1>
 <div class="top-row"><p class="sub"><span data-day-greeting>${timeGreeting()}</span>${me.name?', '+esc(me.name.split(' ')[0]):''} · ${letters.length} letter${letters.length===1?'':'s'} in the post</p>
 <span class="home-actions"><a class="heart nav-bell" href="#/notifications" aria-label="Notifications">${NAV_ICON.bell}<span class="badge" hidden></span></a>
 <a class="heart" href="#/inbox" aria-label="Inbox">♡${unread?'<i></i>':''}</a></span></div>
 ${heroCard('#/dashboard','Break the seal')}
 </div><div class="home-side">
 ${birthdayCard()}
 <p class="eyebrow sec-eyebrow">Continue writing</p>
 ${letters.length?`<div class="cont-grid">${letters.slice(0,4).map((l,i)=>`<a class="cont-card ${i%2?'light':'dark'}" href="#/edit/${l.id}"><strong>For ${esc(l.recipient||'Untitled')}</strong><span>${l.status==='opened'?'Opened':l.status==='ready'||l.published?'Ready to send':'Draft'}${(l.photos||[]).length?' · photos added':''}</span></a>`).join('')}</div>`
 :'<div class="card"><p class="sub">No letters yet.</p><a href="#/write">Create your first →</a></div>'}
 <div id="plus-search"></div>
 <a class="prompt-card" href="#/write"><p class="eyebrow">✦ Today's prompt</p>
 <p class="prompt-title">Who made your year softer?</p><p>Write it in 2 minutes →</p></a>
 <div class="card"><strong>For business owners</strong><p class="sub">Appreciate customers with branded letters. 10 free sends a month.</p><a href="#/business">Business templates →</a></div>
 ${contactDeveloper()}
 </div></div>`);
 wireHeroCycle(); wireGreeting();
 loadPlus().then(x=>x.homeSearch($('#plus-search'))).catch(()=>{});
 maybeGuide();
}
async function photosPage(){ if(!me)return location.hash='#/auth';
 const seq=routeSeq;
 skeleton('grid','profile');
 const {letters}=await api('letters'); if(seq!==routeSeq)return; const all=letters.flatMap(l=>(l.photos||[]).map(p=>({...p,letter:l})));
 shell('photos',`<p class="eyebrow">Photos</p><h2>Your photo boards</h2>
 ${all.length?`<div class="board">${all.map(p=>`<figure class="polaroid"><img loading="lazy" src="/api/photo-owner?letter=${p.letter.id}&photo=${p.id}"><figcaption>${esc(p.caption||p.letter.recipient||'')}</figcaption></figure>`).join('')}</div>`
 :'<div class="card"><p class="sub">No photos yet. Add up to five to a letter.</p><a class="btn" href="#/write">Create a letter</a></div>'}`);}
function profile(){ if(!me)return location.hash='#/auth';
 shell('profile',`<h2 class="page-title">Profile</h2><p class="sub">Your letters, your rules</p>
 <div class="card profile-card"><span class="avatar">${esc((me.name||me.email||'H')[0].toUpperCase())}</span>
 <div><strong>${esc(me.name||me.email)}</strong><p class="lc-meta">${esc(me.email)}</p></div></div>
 <div id="plus-profile"></div>
 <div class="menu-card">
 <a href="#/dashboard"><span>✉</span>My letters &amp; drafts<b>›</b></a>
 <a href="#/inbox"><span>♡</span>Replies inbox<b>›</b></a>
 <a href="#/business"><span>▦</span>Business templates<b>›</b></a>
 <a href="#/photos"><span>▧</span>Photo boards<b>›</b></a>
 <a href="#/notifications"><span>♪</span>Notifications<b>›</b></a>
 <a href="#/birthdays" aria-disabled="true"><span>✦</span>Birthdays<em class="soon-badge">Coming soon</em><b>›</b></a>
 ${me.admin?'<a href="#/admin"><span>✦</span>Admin<b>›</b></a>':''}
 <a href="#" id="tour"><span>◎</span>Replay first-time guide<b>›</b></a></div>
 ${pushCard()}
 <div class="card"><strong>Change password</strong>
 <label>Current password</label><input id="cur-pass" type="password" autocomplete="current-password">
 <label>New password</label><input id="new-pass" type="password" autocomplete="new-password">
 <p class="err" id="pw-err"></p>
 <button class="btn ghost" id="change-pw">Change password</button>
 <p class="note">Changing your password signs out every other session.</p></div>
 <button class="btn ghost" id="out2">Sign out</button>
 <p class="note"><a href="#" id="delacct2">Delete account</a></p>
 ${contactDeveloper()}
 <p class="copyright">© Iconic Kreation 2026</p>`);
 loadPlus().then(x=>x.profileSettings($('#plus-profile'))).catch(()=>{}); wirePushCard();
 $('#tour').onclick=e=>{e.preventDefault();startGuide(0);};
 $('#change-pw').onclick=async()=>{try{await api('auth/change-password',{method:'POST',
   body:{currentPassword:$('#cur-pass').value,newPassword:$('#new-pass').value}});
   $('#pw-err').style.color='inherit';$('#pw-err').textContent='Password changed ✓';
   $('#cur-pass').value='';$('#new-pass').value='';}catch(e){$('#pw-err').textContent=e.message;}};
 $('#out2').onclick=async()=>{await api('auth/logout',{method:'POST'});me=null;location.hash='#/';};
 $('#delacct2').onclick=async e=>{e.preventDefault();if(prompt('Type DELETE to confirm.')==='DELETE'){await api('auth/delete-account',{method:'POST',body:{confirm:'DELETE'}});me=null;location.hash='#/';}};}
async function inbox(){ if(!me)return location.hash='#/auth';
 const seq=routeSeq;
 skeleton('list','letters');
 const {threads,notifications}=await api('inbox'); if(seq!==routeSeq)return;
 shell('letters',`${homeBtn('#/home')}<h2 class="page-title">Inbox</h2><p class="sub">${threads.length} thread${threads.length===1?'':'s'} · replies, right under yours</p>
 <div id="plus-direct-inbox"></div>
 ${notifications.length?notifications.slice(0,8).map(n=>`<div class="card notif-card"><span class="seal-ava">${n.type==='reply'?'↩':'✉'}</span><div><strong>${esc(n.text)}</strong><p class="lc-meta">${new Date(n.at).toLocaleDateString()}</p></div><i class="dot"></i></div>`).join(''):''}
 ${threads.length?threads.map(t=>`<div class="card thread"><strong>${esc(t.letter.recipient||'Letter')}</strong>
 <span class="pill ${t.letter.status}">${t.letter.status}</span>
 <div class="paper mini"><div class="greet">${esc(t.letter.greeting||'')}</div>${esc(t.letter.body||'')}<div class="sig">${esc(t.letter.signature||'')}</div></div>
 ${t.replies.length?t.replies.map(r=>`<div class="reply-card"><p class="eyebrow" style="text-align:left">✦ ${esc(r.fromName)} replied · ${new Date(r.createdAt).toLocaleString()}</p>
 <div class="paper mini"><div class="greet">${esc(r.greeting)}</div>${esc(r.body)}<div class="sig">${esc(r.signature)}</div></div></div>`).join('')
 :'<p class="note">No reply yet. Replies on the same link land here.</p>'}</div>`).join('')
 :'<div class="card"><p class="sub">No letters yet.</p><a class="btn" href="#/write">Write a letter</a></div>'}`);
 loadPlus().then(x=>x.directInbox($('#plus-direct-inbox'),showDirectLetter)).catch(()=>{});}
function showDirectLetter(item,d){
 shell('letters',`${homeBtn('#/inbox')}<h2 class="page-title">A letter for you</h2>
 <p class="sub">${item.anonymous?'From Anonymous':esc(item.fromDisplayName||('@'+(item.fromUsername||'')))}</p>
 <div class="paper paper-${d.openingStyle||'wax'}"><div class="greet">${esc(d.greeting)}</div>\n${esc(d.body)}\n<div class="sig">${esc(d.signature)}</div></div>
 ${d.photos&&d.photos.length?'<button class="btn" id="d-photos" style="margin-top:18px">Open the memory book →</button>':''}
 ${d.photoState==='available'&&d.photosExpireAt?`<p class="note">Pictures erase ${new Date(d.photosExpireAt).toLocaleString()} — 24 hours after opening. The letter and notes stay.</p>`:''}
 <div id="mb-root"></div>
 ${!item.anonymous&&item.fromUsername?'<button class="btn ghost" id="d-reply" style="margin-top:10px">Reply to @'+esc(item.fromUsername)+'</button>':''}
 <a class="btn ghost" href="#/inbox" style="margin-top:10px">Back to inbox</a>`);
 if($('#d-photos'))$('#d-photos').onclick=()=>openMemoryBook(null,{...d,recipient:d.recipient||'you'});
 if($('#d-reply'))$('#d-reply').onclick=()=>{sessionStorage.setItem('direct-to',item.fromUsername);location.hash='#/write';};
}
async function notifications(){ if(!me)return location.hash='#/auth';
 shell('notifications',`${homeBtn('#/home')}<h2 class="page-title">Notifications</h2>
 <p class="sub">Direct letters, replies and openings</p>${pushCard()}<div id="plus-notifs"></div>`); wirePushCard();
 loadPlus().then(x=>x.notificationsPage($('#plus-notifs'),()=>location.hash='#/inbox')).catch(()=>{});}
const GUIDE=[['Create','Tap Create to start a letter.'],['Add your recipient','Their name unlocks the letter. Nicknames work too.'],
['AI draft, your words','Pick a relationship and up to four tones; edit every word.'],['Add photos & notes','Optional 0–5 Polaroids with captions and notes on the back.'],
['Seal & share','Choose an opening style, publish, share one private link.'],['Replies land in your inbox','They reply on the same link — no new link needed.'],
['Business templates','Appreciate customers with branded letters, 10 free sends a month.']];
function maybeGuide(){ if(me&&!localStorage.getItem('guide-done')) startGuide(0); }
function startGuide(i){
 document.querySelector('.guide-overlay')?.remove();
 const [title,body]=GUIDE[i];
 const o=document.createElement('div');o.className='guide-overlay';
 const spots=['Create a letter','Recipient name · Amara','Draft with AI','Add photos (0–5)','Seal & share link →','↩ Amara replied to you','Business templates'];
 o.innerHTML=`<div class="guide-wrap" role="dialog" aria-modal="true">
 <div class="guide-spotlight">${spots[i]}</div><div class="guide-arrow">▲</div>
 <div class="guide-card"><p class="eyebrow">Step ${i+1} of 7</p>
 <h2>${esc(title)}</h2><p class="sub">${esc(body)}</p>
 <p class="dots">${GUIDE.map((_,j)=>`<i class="${j===i?'on':''}"></i>`).join('')}</p></div>
 <div class="row guide-btns"><button class="btn ghost" id="g-skip">Skip tour</button>
 <button class="btn" id="g-next">${i===6?'Start creating →':'Next →'}</button></div></div>`;
 document.body.appendChild(o);
 document.body.classList.add('scroll-locked'); // page must not drag behind the guide
 const done=()=>{localStorage.setItem('guide-done','1');o.remove();document.body.classList.remove('scroll-locked');};
 o.querySelector('#g-skip').onclick=done;
 o.querySelector('#g-next').onclick=()=>{ if(i<6)startGuide(i+1); else {done();location.hash='#/write';} };
}
async function business(){ if(!me)return location.hash='#/auth';
 const seq=routeSeq;
 skeleton('grid','business');
 const [{templates},dash]=await Promise.all([api('business/templates'),api('business/dashboard')]);
 if(seq!==routeSeq)return;
 const q=dash.quota;
 shell('business',`<p class="eyebrow">For business</p><h2 class="page-title">Appreciate customers</h2><p class="sub">Sealed letters your customers actually open.</p><div class="chips"><span class="chip on">All</span><span class="chip">Thank you</span><span class="chip">Seasonal</span><span class="chip">Loyalty</span></div>
 <div class="card quota"><strong>Free plan · ${q.used}/${q.limit} sends used · ${q.remaining} left</strong>
 <div class="bar"><i style="width:${q.used/q.limit*100}%"></i></div>
 <p class="note">Resets ${new Date(q.resetsAt).toLocaleDateString()} · Upgrade for more</p></div>
 <div class="tpl-grid">${templates.map((t,i)=>`<button class="tpl ${i===0?'on':''}" data-t="${t.id}"><span class="tpl-thumb"><i style="background:${['#6d1220','#14532d','#b07d2b','#0f766e','#6b21a8','#1e3a5f'][i%6]}"></i></span><strong>${esc(t.name)}</strong><span>${esc(t.body.slice(0,46))}…</span></button>`).join('')}</div>
 <div class="card"><label>Business name</label><input id="b-name" placeholder="e.g. Iconic Kreation">
 <label>Brand colour</label><input id="b-color" type="color" value="#6d1220">
 <label>Thank-you offer (optional)</label><input id="b-offer" placeholder="e.g. 10% off your next visit">
 <label>Opening style</label>${stylePicker('wax','data-b-style')}
 <label>Customers — one per line: Name, email (email optional)</label>
 <textarea id="b-customers" rows="5" placeholder="Amara, amara@example.com&#10;Tunde"></textarea>
 <label>Or upload CSV</label><input id="b-csv" type="file" accept=".csv,text/csv">
 <p class="err" id="b-err"></p><div id="b-result"></div>
 <button class="btn" id="b-send">Seal &amp; send</button>
 <p class="note">Each customer counts as 1 of your 10 free monthly sends. Batches over your remaining sends are rejected whole — no partial sends.</p></div>
 <p class="eyebrow" style="margin-top:22px">Business dashboard</p><h2 class="page-title">Campaign results</h2>
 <div class="stat-row"><div class="stat"><strong>${dash.stats.sent}</strong><span>Sent</span></div><div class="stat"><strong>${dash.stats.opened}</strong><span>Opened</span></div><div class="stat"><strong>${dash.stats.replied}</strong><span>Replied</span></div></div>
 <div class="card"><strong>Recent activity</strong>
 ${dash.campaigns.map(c=>`<p class="note" style="text-align:left">${esc(c.businessName)} · ${esc(c.template.name)} · ${c.customerCount} customer${c.customerCount===1?'':'s'} · ${new Date(c.createdAt).toLocaleDateString()}</p>`).join('')||'<p class="note">No campaigns yet.</p>'}</div>`);
 let tpl=templates[0]; let businessStyle='wax'; wireStylePicker('data-b-style',id=>{businessStyle=id;});
 document.querySelectorAll('.tpl').forEach(el=>el.onclick=()=>{document.querySelectorAll('.tpl').forEach(x=>x.classList.remove('on'));el.classList.add('on');tpl=templates.find(t=>t.id===el.dataset.t);});
 $('#b-csv').onchange=async e=>{const f=e.target.files[0];if(f)$('#b-customers').value=await f.text();};
 $('#b-send').onclick=async()=>{ $('#b-err').textContent=''; $('#b-send').disabled=true;
  try{const d=await api('business/send',{method:'POST',body:{templateId:tpl.id,businessName:$('#b-name').value,
   brandColor:$('#b-color').value,offer:$('#b-offer').value,openingStyle:businessStyle,customersText:$('#b-customers').value}});
   $('#b-result').innerHTML=`<p class="sub">Sent ✓ ${d.quota.used}/${d.quota.limit} used · ${d.quota.remaining} left</p>`+
    d.sent.map(s=>{const link=location.origin+'/l/'+s.token;return `<p class="note" style="text-align:left">${esc(s.name)}: <a href="${link}">${link}</a>
    · <a target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${encodeURIComponent('A letter arrived for you: '+link)}">WhatsApp</a></p>`;}).join('');
  }catch(e){$('#b-err').textContent=e.message;} finally{$('#b-send').disabled=false;} };
}

boot();
