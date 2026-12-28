// Lazy-loaded enhancements: iOS glass liquid nav, username/profile/search,
// direct-to-username inbox + anonymous. Loaded only when signed in (idle)
// or when a plus screen is opened — never on the visitor landing path.
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  async function api(path, opts = {}) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 25000);
    let r;
    try {
      r = await fetch('/api/' + path, {
        method: opts.method || 'GET', signal: ctl.signal,
        headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
    } catch (e) {
      throw new Error(e && e.name === 'AbortError'
        ? 'That took too long — check your connection and tap again.'
        : 'Network error — check your connection and tap again.');
    } finally { clearTimeout(timer); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || 'Something went wrong.'); e.code = d.code; throw e; }
    return d;
  }
  const ICONS = {
    eyeOff: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.2A9.8 9.8 0 0 1 12 5c5 0 8.5 4.5 10 7a17.6 17.6 0 0 1-3.3 3.7M6.6 6.9A16.9 16.9 0 0 0 2 12c1.5 2.5 5 7 10 7 1.5 0 2.9-.4 4.1-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
    at: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.2"/></svg>',
  };

  /* ---------- iOS Liquid Glass nav: spring droplet + drag ---------- */
  let navWired = false;
  function enhanceNav() {
    const dock = document.querySelector('.dock');
    if (!dock || dock.dataset.enhanced) { placeIndicator(false); return; }
    dock.dataset.enhanced = '1';
    const main = dock.querySelector('.nav-main');
    if (!main) return;
    let pressing = false, dragging = false, dragStart = null, dragMoved = false, baseW = 0;
    const spring = { x: 0, w: 0, vx: 0, vw: 0, tx: 0, tw: 0, raf: 0, placed: false, press: 0, last: 0 };
    dock._spring = spring;
    const indicator = () => dock.querySelector('.nav-indicator');
    function paint() {
      const ind = indicator(); if (!ind) return;
      const stretch = dragging ? 1.12
        : 1 + Math.min(Math.abs(spring.vx) / 3400, 0.30);
      const squashY = 1 - (stretch - 1) * 0.42 + spring.press * 0.10;
      const magnify = 1 + spring.press * 0.07;
      ind.style.width = spring.w + 'px';
      ind.style.transform = `translateX(${spring.x}px) scaleX(${stretch * magnify}) scaleY(${squashY * magnify})`;
    }
    dock._paint = paint;
    function step(t) {
      spring.raf = 0;
      const dt = Math.min((t - (spring.last || t)) / 1000, 0.032) || 0.016;
      spring.last = t;
      const k = dragging ? 520 : 210, c = dragging ? 38 : 19;
      spring.vx += (-k * (spring.x - spring.tx) - c * spring.vx) * dt;
      spring.vw += (-k * (spring.w - spring.tw) - c * spring.vw) * dt;
      spring.x += spring.vx * dt; spring.w += spring.vw * dt;
      spring.press += ((pressing ? 1 : 0) - spring.press) * Math.min(dt * 18, 1);
      paint();
      const settled = Math.abs(spring.x - spring.tx) < 0.15 && Math.abs(spring.vx) < 6 &&
        Math.abs(spring.w - spring.tw) < 0.15 &&
        Math.abs(spring.press - (pressing ? 1 : 0)) < 0.02;
      if (!settled || dragging) spring.raf = requestAnimationFrame(step);
      else { spring.x = spring.tx; spring.w = spring.tw; spring.vx = spring.vw = 0; spring.last = 0; paint(); }
    }
    function kick() { if (!spring.raf && !reduced.matches) spring.raf = requestAnimationFrame(step); }
    dock._kick = kick;
    let glowRaf = 0, glowAt = null;
    main.addEventListener('pointermove', e => {
      const r = main.getBoundingClientRect();
      // Glass glow vars repaint the blurred pill: coalesce to one per frame.
      glowAt = { x: e.clientX, y: e.clientY, r };
      if (!glowRaf) glowRaf = requestAnimationFrame(() => {
        glowRaf = 0; if (!glowAt) return;
        const { x, y, r: rr } = glowAt;
        dock.style.setProperty('--mx', ((x - rr.left) / rr.width * 100) + '%');
        dock.style.setProperty('--my', ((y - rr.top) / rr.height * 100) + '%');
        dock.style.setProperty('--shx', ((x - rr.left) / rr.width - .5) * 10 + 'px');
      });
      if (!pressing || !dragStart || reduced.matches) return;
      const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
      if (!dragging && Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        dragging = true; dragMoved = true; baseW = spring.tw || spring.w;
        main.setPointerCapture?.(e.pointerId);
      }
      if (!dragging) return;
      const w = baseW;
      spring.tx = Math.max(5, Math.min(e.clientX - r.left - w / 2, r.width - w - 5));
      spring.tw = w * 1.12;
      let best = null, bestD = 1e9;
      main.querySelectorAll('a').forEach(a => {
        const d = Math.abs((a.offsetLeft + a.offsetWidth / 2) - (spring.tx + w / 2));
        a.classList.toggle('preview', d < a.offsetWidth / 2);
        if (d < bestD) { bestD = d; best = a; }
      });
      dock._dragTarget = best;
      kick();
    });
    main.addEventListener('pointerdown', e => {
      pressing = true; dragMoved = false;
      dragStart = { x: e.clientX, y: e.clientY };
      dock.classList.add('pressing'); kick();
    });
    const endPress = (e, select) => {
      const wasDragging = dragging;
      pressing = false; dragging = false; dragStart = null;
      dock.classList.remove('pressing');
      main.querySelectorAll('a.preview').forEach(a => a.classList.remove('preview'));
      if (wasDragging && select && dock._dragTarget) {
        const href = dock._dragTarget.getAttribute('href');
        dock._suppressClickUntil = Date.now() + 350;
        if (href && location.hash !== href) location.hash = href;
      }
      dock._dragTarget = null;
      placeIndicator(true); kick();
    };
    main.addEventListener('pointerup', e => endPress(e, true));
    main.addEventListener('pointercancel', e => endPress(e, false));
    main.addEventListener('click', e => {
      if (dock._suppressClickUntil && Date.now() < dock._suppressClickUntil) {
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
    placeIndicator(false);
    refreshBadge();
  }
  function placeIndicator(animate) {
    const dock = document.querySelector('.dock');
    if (!dock) return;
    const ind = dock.querySelector('.nav-indicator');
    const active = dock.querySelector('.nav-main a.on');
    if (!ind) return;
    if (!active) { ind.style.opacity = '0'; return; }
    ind.style.opacity = '1';
    const spring = dock._spring;
    if (!spring) { // physics module state not ready: static placement
      ind.style.width = active.offsetWidth + 'px';
      ind.style.transform = `translateX(${active.offsetLeft}px)`;
      return;
    }
    spring.tx = active.offsetLeft; spring.tw = active.offsetWidth;
    if (!animate || !spring.placed || reduced.matches) {
      spring.x = spring.tx; spring.w = spring.tw; spring.vx = spring.vw = 0;
      spring.placed = true; dock._paint?.(); return;
    }
    spring.placed = true; dock._kick?.();
  }
  let badgeAt = 0;
  async function refreshBadge(force) {
    if (!force && Date.now() - badgeAt < 30000) return;
    badgeAt = Date.now();
    try {
      const d = await api('notifications');
      document.querySelectorAll('.nav-bell .badge').forEach(b => {
        b.hidden = !d.unread; b.textContent = d.unread > 9 ? '9+' : d.unread;
      });
    } catch (e) { /* badge is optional */ }
  }

  /* ---------- username search card (home) ---------- */
  function homeSearch(root) {
    if (!root) return;
    root.innerHTML = `<div class="card plus-card"><strong>Send to a username</strong>
      <p class="sub">Find someone and drop a letter straight in their inbox — named or anonymous. Share links still work too.</p>
      <input id="plus-q" class="search" placeholder="Search @username" autocomplete="off">
      <div id="plus-results"></div></div>`;
    const input = root.querySelector('#plus-q'), out = root.querySelector('#plus-results');
    let timer = 0;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) { out.innerHTML = ''; return; }
      timer = setTimeout(async () => {
        try {
          const { users } = await api('users/search?q=' + encodeURIComponent(q));
          out.innerHTML = users.length ? users.map(u => `
            <button type="button" class="plus-result" data-user="${esc(u.username)}" data-name="${esc(u.displayName || '')}" ${u.isSelf ? 'disabled' : ''}>
              <span class="plus-ava">${esc(u.initials)}</span>
              <span class="lc-main"><strong>${esc(u.displayName || '@' + u.username)}</strong>
              <span class="lc-meta">@${esc(u.username)}${u.isSelf ? ' · this is you — registered and findable' : u.allowDirectLetters ? ' · accepts direct' + (u.allowAnonymousDirectLetters ? ' + anonymous' : '') : ' · direct off'}</span></span>
            </button>`).join('')
            : '<p class="note">No public user found. They may be private or have no username yet.</p>';
          out.querySelectorAll('[data-user]').forEach(b => b.onclick = () => {
            sessionStorage.setItem('direct-to', b.dataset.user);
            if (b.dataset.name) sessionStorage.setItem('direct-name', b.dataset.name);
            location.hash = '#/write';
          });
        } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
      }, 250);
    });
  }

  /* ---------- profile settings ---------- */
  async function profileSettings(root, notice) {
    if (!root) return;
    root.innerHTML = '<div class="card plus-card"><p class="sub">Loading profile…</p></div>';
    let prof;
    try { prof = (await api('profile/me')).profile; }
    catch (e) { root.innerHTML = `<div class="card plus-card"><p class="err">${esc(e.message)}</p></div>`; return; }
    const toggle = (id, title, sub, on) => `
      <label class="plus-toggle"><span class="lc-main"><strong>${title}</strong>
      <span class="lc-meta">${sub}</span></span>
      <input type="checkbox" class="switch" id="${id}" ${on ? 'checked' : ''}></label>`;
    root.innerHTML = `<div class="card plus-card">
      <div class="plus-row"><span class="plus-ava">${esc(prof.initials)}</span>
      <div><strong>${esc(prof.displayName || 'Your profile')}</strong>
      <p class="lc-meta">${prof.username ? '@' + esc(prof.username) : 'No username yet — claim one to receive direct letters'}</p></div></div>
      ${prof.username ? `<label>Username</label><p class="plus-username">@${esc(prof.username)}</p><input type="hidden" id="pf-username" value="${esc(prof.username)}">` : `<label>Username</label>
      <div class="row"><input id="pf-username" value="" placeholder="e.g. amara.writes" autocomplete="off">
      <button type="button" class="btn small" id="pf-claim">Claim</button></div>
      <p class="note" id="pf-avail"></p>`}
      <label>Display name</label><input id="pf-name" value="${esc(prof.displayName || '')}" maxlength="80">
      <label>Bio</label><input id="pf-bio" value="${esc(prof.bio || '')}" maxlength="200" placeholder="A line about you">
      ${toggle('pf-public', 'Public profile', 'People can find you by username search', prof.visibility === 'public')}
      ${toggle('pf-direct', 'Allow direct letters', 'Letters sent to your username land in your inbox', prof.allowDirectLetters)}
      ${toggle('pf-anon', 'Allow anonymous letters', 'Sender name and username stay hidden from you', prof.allowAnonymousDirectLetters)}
      <label>Direct letters from</label>
      <select id="pf-from"><option value="everyone" ${prof.directFrom !== 'accepted' ? 'selected' : ''}>Everyone</option>
      <option value="accepted" ${prof.directFrom === 'accepted' ? 'selected' : ''}>Only people I accepted before</option></select>
      <p class="err" id="pf-err" role="alert" aria-live="polite" ${notice ? 'style="color:inherit"' : ''}>${notice ? esc(notice) : ''}</p>
      <button type="button" class="btn" id="pf-save">Save profile</button>
      <div id="pf-blocks"></div></div>`;
    const err = root.querySelector('#pf-err');
    let availTimer = 0;
    root.querySelector('#pf-username').addEventListener('input', e => { if(!root.querySelector('#pf-avail')) return;
      clearTimeout(availTimer);
      const v = e.target.value.trim();
      if (v.length < 3) { root.querySelector('#pf-avail').textContent = ''; return; }
      availTimer = setTimeout(async () => {
        try {
          const d = await api('users/availability?username=' + encodeURIComponent(v));
          root.querySelector('#pf-avail').textContent =
            d.available ? `@${d.username} is available` : (d.error || 'That username is taken.');
        } catch (x) { /* optional */ }
      }, 300);
    });
    const claimBtn=root.querySelector('#pf-claim'); if(claimBtn) claimBtn.onclick = async () => {
      if (claimBtn.disabled) return;
      const avail = root.querySelector('#pf-avail');
      err.textContent = '';
      if (!root.querySelector('#pf-username').value.trim()) {
        if (avail) avail.textContent = 'Type a username first, then tap Claim.';
        root.querySelector('#pf-username').focus(); return;
      }
      claimBtn.disabled = true; claimBtn.textContent = 'Claiming…';
      if (avail) avail.textContent = 'Claiming your username…';
      try {
        const d = await api('profile/username', { method: 'POST',
          body: { username: root.querySelector('#pf-username').value } });
        profileSettings(root, `Username claimed: @${d.username}`);
      } catch (e) {
        claimBtn.disabled = false; claimBtn.textContent = 'Claim';
        if (avail) avail.textContent = e.message;
        err.style.color = ''; err.textContent = e.message;
      }
    };
    const saveBtn = root.querySelector('#pf-save');
    saveBtn.onclick = async () => {
      if (saveBtn.disabled) return;
      err.textContent = '';
      saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
      try {
        const saved = await api('profile', { method: 'POST', body: {
          username: root.querySelector('#pf-username').value,
          displayName: root.querySelector('#pf-name').value,
          bio: root.querySelector('#pf-bio').value,
          visibility: root.querySelector('#pf-public').checked ? 'public' : 'private',
          allowDirectLetters: root.querySelector('#pf-direct').checked,
          allowAnonymousDirectLetters: root.querySelector('#pf-anon').checked,
          directFrom: root.querySelector('#pf-from').value,
        } });
        profileSettings(root, saved.profile && saved.profile.username
          ? `Profile saved. Username @${saved.profile.username} is registered.` : 'Profile saved.');
      } catch (e) {
        saveBtn.disabled = false; saveBtn.textContent = 'Save profile';
        err.style.color = ''; err.textContent = e.message;
        err.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    };
    try {
      const { blocks } = await api('blocks');
      if (blocks.length) {
        const box = root.querySelector('#pf-blocks');
        box.innerHTML = `<p class="note" style="text-align:left"><strong>Blocked senders (${blocks.length})</strong></p>` +
          blocks.map(b => `<div class="plus-row" style="margin:8px 0">
            <span class="lc-main">${b.anonymous ? 'Anonymous sender' : 'Sender'} · ${new Date(b.createdAt).toLocaleDateString()}</span>
            <button type="button" class="btn small ghost" data-unblock="${esc(b.id)}">Unblock</button></div>`).join('');
        box.querySelectorAll('[data-unblock]').forEach(b => b.onclick = async () => {
          await api('blocks/unblock', { method: 'POST', body: { id: b.dataset.unblock } });
          profileSettings(root);
        });
      }
    } catch (e) { /* blocks list optional */ }
  }

  /* ---------- editor: send direct (publish step) ---------- */
  function editorDirect(root, ctx) {
    if (!root) return;
    const preset = sessionStorage.getItem('direct-to') || '';
    root.innerHTML = `<div class="card plus-card">
      <strong>Or send to a username</strong>
      <p class="sub">Drops into their inbox with a notification. The share link above still works — use either, or both.</p>
      <label>Their username</label>
      <input id="ed-user" value="${esc(preset)}" placeholder="@username" autocomplete="off">
      <label class="plus-toggle"><span>${ICONS.eyeOff}</span>
        <span class="lc-main"><strong>Send anonymously</strong>
        <span class="lc-meta">They will not see your name or username. Sign generically — your signature shows as written.</span></span>
        <input type="checkbox" class="switch" id="ed-anon"></label>
      <p class="err" id="ed-err"></p><p class="note" id="ed-ok"></p>
      <button type="button" class="btn" id="ed-send">Send to inbox</button></div>`;
    root.querySelector('#ed-send').onclick = async () => {
      const err = root.querySelector('#ed-err'), ok = root.querySelector('#ed-ok');
      err.textContent = ''; ok.textContent = '';
      const btn = root.querySelector('#ed-send'); btn.disabled = true;
      try {
        const letter = await ctx.ensureSaved();
        if (!letter || !letter.id) throw new Error('Save the letter first, then send it direct.');
        const d = await api(`letters/${letter.id}/send-direct`, { method: 'POST', body: {
          username: root.querySelector('#ed-user').value,
          anonymous: root.querySelector('#ed-anon').checked,
        } });
        sessionStorage.removeItem('direct-to');
        ok.textContent = d.anonymous
          ? `Sent anonymously to @${d.username}. It is in their inbox now.`
          : `Sent to @${d.username}. It is in their inbox now.`;
        ctx.onSent?.(d.letter);
      } catch (e) { err.textContent = e.message; }
      finally { btn.disabled = false; }
    };
  }

  /* ---------- direct inbox section ---------- */
  async function directInbox(root, openLetter) {
    if (!root) return;
    let items = [];
    try { items = (await api('direct-inbox')).items; }
    catch (e) { root.innerHTML = ''; return; }
    if (!items.length) {
      root.innerHTML = `<div class="card plus-card"><strong>Direct letters</strong>
        <p class="sub">Letters sent to your username will land here. Claim a username in Profile so people can find you.</p></div>`;
      return;
    }
    root.innerHTML = `<h3>Direct letters</h3>` + items.map(i => `
      <div class="card plus-card" data-item="${i.id}">
        <div class="plus-row"><span class="plus-ava">${i.anonymous ? '?' : esc((i.fromDisplayName || i.fromUsername || '?')[0].toUpperCase())}</span>
        <div class="lc-main"><strong>${i.anonymous ? 'Anonymous' : esc(i.fromDisplayName || '@' + i.fromUsername)}</strong>
        <span class="lc-meta">${i.anonymous ? 'Anonymous letter' : '@' + esc(i.fromUsername || '')} · ${new Date(i.createdAt).toLocaleDateString()}</span></div>
        <span class="plus-badge">${esc(i.state)}</span></div>
        <p class="sub" style="margin-top:8px">${esc(i.preview || '')}</p>
        ${i.state === 'pending' ? `<div class="plus-actions">
          <button type="button" class="btn small" data-act="accept">Accept &amp; read</button>
          <button type="button" class="btn small ghost" data-act="block">Block</button>
          <button type="button" class="btn small ghost" data-act="report">Report</button></div>`
        : i.state === 'accepted' ? `<div class="plus-actions">
          <button type="button" class="btn small" data-act="open">Open letter</button></div>` : ''}
      </div>`).join('');
    root.querySelectorAll('[data-item]').forEach(card => {
      card.querySelectorAll('[data-act]').forEach(btn => btn.onclick = async () => {
        const itemId = card.dataset.item, act = btn.dataset.act;
        btn.disabled = true;
        try {
          if (act === 'open') {
            const d = await api(`direct-inbox/${itemId}/open`, { method: 'POST', body: {} });
            if (d.letter) openLetter(d.item, d.letter);
          } else {
            const reason = act === 'report' ? (prompt('Tell the admin what is wrong:') || '') : undefined;
            await api(`direct-inbox/${itemId}/action`, { method: 'POST', body: { action: act, reason } });
            if (act === 'accept') {
              const d = await api(`direct-inbox/${itemId}/open`, { method: 'POST', body: {} });
              if (d.letter) { openLetter(d.item, d.letter); return; }
            }
            directInbox(root, openLetter); refreshBadge(true);
          }
        } catch (e) { alert(e.message); btn.disabled = false; }
      });
    });
  }

  /* ---------- notifications page ---------- */
  async function notificationsPage(root, goInbox) {
    if (!root) return;
    root.innerHTML = '<p class="sub">Loading…</p>';
    try {
      const d = await api('notifications');
      root.innerHTML = d.notifications.length ? d.notifications.map(n => `
        <div class="card notif-card"><span class="seal-ava">${n.anonymous ? '?' : '✉'}</span>
        <div><strong>${esc(n.text)}</strong>
        <p class="lc-meta">${new Date(n.createdAt).toLocaleString()}${n.read ? '' : ' · new'}</p></div>
        ${n.read ? '' : '<i class="dot"></i>'}</div>`).join('')
        : '<div class="card"><p class="sub">No notifications yet. Direct letters and replies will show here.</p></div>';
      if (d.unread) { await api('notifications/read', { method: 'POST', body: {} }); refreshBadge(true); }
      root.querySelectorAll('.notif-card').forEach(c => c.onclick = goInbox);
    } catch (e) { root.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }

  window.LettersPlus = { enhanceNav, placeIndicator, refreshBadge,
    homeSearch, profileSettings, editorDirect, directInbox, notificationsPage };
  enhanceNav();
})();
