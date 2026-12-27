(function () {
// Memory-book picture viewer, adapted from the uploaded prototype:
// shelf -> cover opens -> picture page + handwritten side-note page,
// bending page flip (10 strips) driven by swipe/drag, tap edges,
// arrows and keyboard. Inline it is just the borderless shelf; tapping
// it expands into a full-screen immersive overlay (background scene,
// book edge-to-edge, floating glass controls, no card frame).
// Expired pictures keep their notes. SVG icons only, no emoji.
// Pure helpers exported for tests.
const clampPage = (i, total) => Math.max(0, Math.min(i, total - 1));
// Opening is deliberately staged (~2.6s): lift off shelf, shelf
// recedes, brief hold on the closed cover, then a slow cover turn.
const OPENING = { lift: 700, recede: 850, hold: 220, coverTurn: 1550, fan: 1050 };
function buildSpreads(letter) {
  const photos = (letter?.photos || []).slice(0, 5);
  if (!photos.length) return [];
  const expired = letter.photoState === 'expired' || letter.photoState === 'erased';
  const spreads = [{ kind: 'cover' }];
  photos.forEach((ph, i) => spreads.push({
    kind: 'photo', index: i, note: ph.note || ph.caption || '',
    url: expired ? null : (ph.url || null), expired: expired || !ph.url,
  }));
  spreads.push({ kind: 'end' });
  return spreads;
}
const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = (name, cls = 'mb-icon') =>
  `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

function ensureMbIcons(){
  if(document.getElementById('mb-icons')) return;
  const d=document.createElement('div'); d.id='mb-icons'; d.setAttribute('aria-hidden','true');
  d.style.cssText='position:absolute;width:0;height:0;overflow:hidden';
  d.innerHTML=`<svg><symbol id="i-book" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6c-2-1.6-4.5-2-8-2v14c3.5 0 6 .4 8 2 2-1.6 4.5-2 8-2V4c-3.5 0-6 .4-8 2z"/><path d="M12 6v14"/></symbol><symbol id="i-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></symbol><symbol id="i-chev-l" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m14.5 5.5-6.5 6.5 6.5 6.5"/></symbol><symbol id="i-chev-r" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9.5 5.5 6.5 6.5-6.5 6.5"/></symbol><symbol id="i-clock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></symbol><symbol id="i-image" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m4 18 5.5-5.5 3 3L17 11l3 3"/></symbol><symbol id="i-send" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3 10 14"/><path d="M21 3 14 21l-4-7-7-4z"/></symbol></svg>`;
  document.body.appendChild(d);
}
function mountMemoryBook(root, letter, opts = {}) {
  ensureMbIcons();
  const spreads = buildSpreads(letter);
  if (!spreads.length) { root.remove(); return null; }
  const total = spreads.length, picTotal = total - 2;
  const name = letter.recipientName || letter.recipient || 'you';
  const date = letter.createdAt
    ? new Date(letter.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let cur = 0, busy = false, drag = null, moved = false;
  let immersive = false, placeholder = null;
  root.classList.add('mb');
  root.innerHTML = `
    <div class="mb-scene" aria-hidden="true"></div>
    <div class="mb-progress" aria-hidden="true">${Array.from({ length: picTotal },
      (_, i) => `<span data-seg="${i}"></span>`).join('')}</div>
    <div class="mb-head"><span class="mb-title">${svg('book')} Our Year in Pictures</span>
      <button type="button" class="mb-close" aria-label="Close book viewer">${svg('x')}</button></div>
    <div class="mb-stage" role="group" aria-label="Memory book, swipe to turn pages">
      <div class="mb-book"></div></div>
    <div class="mb-nav">
      <button type="button" class="mb-prev" aria-label="Previous page">${svg('chev-l')}</button>
      <span class="mb-count" aria-live="polite"></span>
      <button type="button" class="mb-next" aria-label="Next page">${svg('chev-r')}</button>
    </div>
    ${letter.photosExpireAt && letter.photoState === 'available'
      ? `<p class="mb-expiry">${svg('clock')} Pictures erase ${esc(new Date(letter.photosExpireAt).toLocaleString())} — 24 hours after opening. Notes and letter stay.</p>` : ''}`;
  // Full-screen takeover: move the viewer to <body> so no card, page
  // padding or ancestor can frame it; a placeholder marks its home.
  function openImmersive() {
    if (immersive) return;
    immersive = true;
    placeholder = document.createComment('memory-book');
    root.replaceWith(placeholder);
    document.body.appendChild(root);
    document.body.classList.add('mb-lock');
    root.classList.add('mb-immersive');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Our Year in Pictures, memory book viewer');
    if (!reduced.matches) {
      // overlay itself is opaque from frame one (no page flash behind);
      // only the scene and book settle in
      root.querySelector('.mb-scene')?.animate(
        [{ opacity: 0 }, { opacity: 1 }], { duration: 520, easing: 'ease-out' });
      root.querySelector('.mb-stage')?.animate(
        [{ transform: 'translateY(16px) scale(.985)' }, { transform: 'none' }],
        { duration: 560, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
    root.focus({ preventScroll: true });
  }
  function closeImmersive() {
    if (!immersive) return;
    immersive = false;
    root.classList.remove('mb-immersive');
    root.removeAttribute('role');
    root.removeAttribute('aria-modal');
    root.removeAttribute('aria-label');
    document.body.classList.remove('mb-lock');
    placeholder?.replaceWith(root);
    placeholder = null;
    cur = 0; busy = false; drag = null; rest();
  }
  const stage = root.querySelector('.mb-stage'), book = root.querySelector('.mb-book');
  const N = 10;
  const coverHtml = `<div class="mb-cover">${svg('seal', 'mb-seal')}
    <strong>Our Year in Pictures</strong><span>For ${esc(name)}</span><small>Tap to open</small></div>`;
  const pageHtml = s => {
    if (s.kind === 'cover') return { l: '', r: coverHtml };
    if (s.kind === 'end') return {
      l: `<div class="mb-end"><strong>Until next year, ${esc(name)}.</strong></div>`,
      r: `<div class="mb-end"><p>The words are yours to keep.</p>
        <button type="button" class="mb-btn mb-reply">${svg('send')} Reply with a letter</button>
        <button type="button" class="mb-btn ghost mb-seal-again">Seal it again</button></div>` };
    const media = s.expired
      ? `<div class="mb-photo mb-expired" role="img" aria-label="Picture expired">${svg('image')}
           <strong>Pictures expired</strong><span>Erased 24 hours after opening. The note stays.</span></div>`
      : `<figure class="mb-photo"><img src="${esc(s.url)}" alt="Picture ${s.index + 1} of ${picTotal}" draggable="false" loading="lazy"></figure>`;
    return { l: media, r: `<div class="mb-note"><small>${esc(date)}${date ? ' · ' : ''}Page ${s.index + 1} of ${picTotal}</small>${esc(s.note || 'A moment worth keeping.')}</div>` };
  };
  const shut = c => {
    book.style.setProperty('--c', c);
    book.style.transform = `translateX(${-25 * c}%) scale(${1 + .38 * c}) perspective(1100px) rotateX(${14 * (1 - c)}deg)`;
  };
  const closedAt = i => (total > 1 && i === 0 ? 1 : 0);
  function rest() {
    const s = pageHtml(spreads[cur]);
    book.innerHTML = `<div class="mb-page mb-l">${s.l}</div><div class="mb-page mb-r">${s.r}</div>`;
    book.style.visibility = cur === 0 ? 'hidden' : '';
    stage.querySelector('.mb-shelf')?.remove();
    if (cur === 0) {
      const spine = (h, k) => `<div class="mb-spine" style="height:${h}%;--k:${k}"></div>`;
      const el = document.createElement('div');
      el.className = 'mb-shelf';
      el.innerHTML = `<div class="mb-row">${spine(82, '#2F5D50')}${spine(92, '#C69C4A')}${spine(76, '#35456B')}
        <button type="button" class="mb-front" aria-label="Open the memory book">${coverHtml}</button>
        ${spine(88, '#8A2A3E')}${spine(72, '#B86B4B')}${spine(94, '#4E3A5E')}</div>
        <div class="mb-plank"></div><div class="mb-lip"></div>`;
      el.addEventListener('pointerdown', e => e.stopPropagation());
      el.addEventListener('click', e => { e.stopPropagation(); go(1); });
      stage.appendChild(el);
    }
    shut(closedAt(cur));
    root.querySelector('.mb-count').textContent =
      cur === 0 ? 'Cover' : cur === total - 1 ? 'The end' : `${cur} of ${picTotal}`;
    root.querySelector('.mb-prev').disabled = !cur;
    root.querySelector('.mb-next').disabled = cur === total - 1;
    root.querySelectorAll('[data-seg]').forEach((seg, i) =>
      seg.classList.toggle('on', cur >= i + 1));
    book.querySelector('.mb-seal-again')?.addEventListener('click', () => go(0));
    book.querySelector('.mb-reply')?.addEventListener('click', () => {
      closeImmersive(); opts.onReply?.();
    });
    // broken picture -> expired-style placeholder, note untouched
    book.querySelectorAll('.mb-photo img').forEach(img =>
      img.addEventListener('error', () => {
        img.closest('.mb-photo').outerHTML =
          `<div class="mb-photo mb-expired" role="img" aria-label="Picture could not load">${svg('image')}
             <strong>Picture unavailable</strong><span>The note stays.</span></div>`;
      }, { once: true }));
  }
  function make(a, b) {
    const W = book.clientWidth / 2, w = W / N, A = pageHtml(spreads[a]), B = pageHtml(spreads[b]);
    book.innerHTML = `<div class="mb-page mb-l">${A.l}</div><div class="mb-page mb-r">${B.r}</div><div class="mb-turn"></div>`;
    let parent = book.querySelector('.mb-turn'); const strips = [];
    for (let i = 0; i < N; i++) {
      const s = document.createElement('div');
      s.className = 'mb-strip';
      s.style.width = (w + .7) + 'px'; s.style.left = i ? w + 'px' : '0';
      s.innerHTML = `<div class="mb-face"><div class="mb-in" style="width:${W}px;left:${-i * w}px">${A.r}</div><div class="mb-shade"></div></div>
        <div class="mb-face mb-back"><div class="mb-in" style="width:${W}px;left:${-(N - 1 - i) * w}px">${B.l}</div><div class="mb-shade"></div></div>`;
      parent.appendChild(s); parent = s; strips.push(s);
    }
    return { a, b, p: 0, strips };
  }
  function paint(t, p) {
    t.p = p; const bend = Math.sin(Math.PI * p); let prev = 0;
    t.strips.forEach((s, i) => {
      const ang = Math.max(-180, Math.min(0, -180 * p + bend * (-30 + 70 * i / (N - 1))));
      s.style.transform = `rotateY(${ang - prev}deg)`; prev = ang;
      const d = Math.abs(Math.sin(ang * Math.PI / 180));
      s.querySelectorAll(':scope>.mb-face>.mb-shade').forEach(e => e.style.opacity = .28 * d);
    });
    shut(closedAt(t.a) * (1 - p) + closedAt(t.b) * p);
  }
  function run(t, to, opts = {}) {
    busy = true; const from = t.p;
    const ms = opts.ms ?? Math.max(320, 1050 * Math.abs(to - from)); let t0;
    // quartic ease: gentle start, unhurried middle, soft landing
    const ease = opts.ease || (x => x < .5 ? 8 * x ** 4 : 1 - Math.pow(-2 * x + 2, 4) / 2);
    requestAnimationFrame(function f(now) {
      t0 ??= now;
      const x = Math.min(1, (now - t0) / ms);
      paint(t, from + (to - from) * ease(x));
      if (x < 1) requestAnimationFrame(f);
      else { cur = to ? t.b : t.a; busy = false; rest(); opts.onDone?.(); }
    });
  }
  const settle = anim => anim.finished.catch(() => {});
  const pause = ms => new Promise(r => setTimeout(r, ms));
  function go(i) {
    i = clampPage(i, total);
    if (busy || i === cur) return;
    if (i > 0) openImmersive();
    if (reduced.matches) { cur = i; rest(); return; }
    if (cur === 0 && i === 1) { // staged opening, never a snap reveal
      busy = true;
      (async () => {
        const shelf = stage.querySelector('.mb-shelf');
        if (shelf) {
          shelf.style.pointerEvents = 'none';
          // 1) the chosen book lifts off the shelf toward the reader
          const front = shelf.querySelector('.mb-front');
          const lift = front?.animate([
            { transform: 'translateY(0) scale(1)' },
            { transform: 'translateY(-16px) scale(1.05)', offset: .55 },
            { transform: 'translateY(-8px) scale(1.09)' },
          ], { duration: OPENING.lift, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
          // 2) shelf, spines and plank recede and fade behind it
          shelf.querySelectorAll('.mb-spine,.mb-plank,.mb-lip').forEach((el, k) =>
            el.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(18px)' }],
              { duration: OPENING.recede, delay: 140 + k * 45, easing: 'ease-in-out', fill: 'forwards' }));
          if (lift) await settle(lift);
          // closed book fades in underneath as the shelf front dissolves
          book.style.visibility = '';
          book.animate([{ opacity: 0 }, { opacity: 1 }],
            { duration: 520, easing: 'ease-out', fill: 'both' });
          await settle(shelf.animate([{ opacity: 1 }, { opacity: 0 }],
            { duration: 560, easing: 'ease-in-out', fill: 'forwards' }));
          shelf.remove();
          // 3) brief hold so the closed cover registers before it turns
          await pause(OPENING.hold);
        }
        // 4) the cover itself turns, slowly, revealing picture + note
        const t = make(0, 1);
        book.style.visibility = '';
        paint(t, 0);
        run(t, 1, {
          ms: OPENING.coverTurn,
          onDone: () => [0, 240].forEach(d => { // pages settle after opening
            const f = document.createElement('div'); f.className = 'mb-fan';
            book.appendChild(f);
            f.animate([
              { transform: 'perspective(900px) rotateY(0)', opacity: .16 },
              { transform: 'perspective(900px) rotateY(-180deg)', opacity: 0 },
            ], { duration: OPENING.fan, delay: d, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' })
              .onfinish = () => f.remove();
          }),
        });
      })();
      return;
    }
    const fwd = i > cur, t = make(Math.min(i, cur), Math.max(i, cur));
    book.style.visibility = '';
    paint(t, fwd ? 0 : 1); run(t, fwd ? 1 : 0);
  }
  stage.addEventListener('pointerdown', e => {
    if (!busy) drag = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    moved = false;
  });
  stage.addEventListener('pointermove', e => {
    if (!drag || reduced.matches) return;
    const dx = e.clientX - drag.x;
    if (!moved) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return;
      const d = dx < 0 ? 1 : -1;
      if (!spreads[cur + d]) { drag = null; return; }
      moved = true; drag.d = d;
      drag.turn = make(Math.min(cur, cur + d), Math.max(cur, cur + d));
      book.style.visibility = '';
      stage.setPointerCapture?.(e.pointerId);
    }
    const q = Math.max(0, Math.min(1, -dx * drag.d / (stage.clientWidth * .75)));
    drag.q = q; paint(drag.turn, drag.d > 0 ? q : 1 - q);
  });
  stage.addEventListener('pointerup', e => {
    if (drag && moved) {
      const v = -(e.clientX - drag.x) * drag.d / Math.max(1, e.timeStamp - drag.t);
      const ok = drag.q > .35 || (v > .5 && drag.q > .08);
      run(drag.turn, (drag.d > 0) === ok ? 1 : 0);
    }
    drag = null;
  });
  stage.addEventListener('pointercancel', () => { drag = null; if (!busy) rest(); });
  stage.addEventListener('click', e => {
    if (moved) { moved = false; return; }
    if (e.target.closest('button, .mb-note, .mb-shelf')) return;
    const r = stage.getBoundingClientRect();
    go(e.clientX > r.left + r.width / 2 || cur === 0 ? cur + 1 : cur - 1);
  });
  root.querySelector('.mb-prev').addEventListener('click', () => go(cur - 1));
  root.querySelector('.mb-next').addEventListener('click', () => go(cur + 1));
  root.querySelector('.mb-close').addEventListener('click', closeImmersive);
  root.tabIndex = 0;
  root.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') go(cur + 1);
    if (e.key === 'ArrowLeft') go(cur - 1);
    if (e.key === 'Escape') closeImmersive();
  });
  rest();
  return {
    go, page: () => cur, total,
    open: () => go(Math.max(1, cur)), close: closeImmersive,
    immersive: () => immersive,
  };
}

window.MemoryBook={mount:mountMemoryBook,buildSpreads,OPENING};
})();
