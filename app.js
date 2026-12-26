const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let me = null;
async function api(path, opts = {}) {
  const r = await fetch('/api/' + path, { headers: { 'Content-Type': 'application/json' }, ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong.');
  return d;
}
const envelope = (label='') => `<div class="env-wrap"><div class="envelope" id="env">
  <div class="letter-in">${esc(label)}</div><div class="flap"></div><div class="seal">✦</div></div></div>`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

async function boot() { me = (await api('auth/me').catch(() => ({user:null}))).user; route(); }
addEventListener('hashchange', route);
function route() {
  const h = location.hash.slice(2) || '';
  const [page, arg] = h.split('/');
  ({ '': landing, write: () => editor(null), auth, dashboard, edit: () => editor(arg),
     privacy, admin, l: () => recipient(arg) }[page] || landing)();
  scrollTo(0, 0);
}

/* C1 landing */
function landing() {
  app.innerHTML = `<div class="fade"><p class="eyebrow">End-of-year letters · Free</p>
  <h1>Send a letter they open like real mail.</h1>
  <p class="sub">Write it, add up to five photos with notes, share one private link.
  They enter their name — and break the seal.</p>
  ${envelope('A letter, sealed with care')}
  <a class="btn" href="#/write">Write a letter →</a>
  <p class="note">Start writing now — no account needed.<br>Sign up only to save or publish.</p>
  ${me ? `<a class="btn ghost" href="#/dashboard">My letters</a>` : `<a class="btn ghost" href="#/auth">Log in</a>`}
  <div class="steps"><span>1&nbsp; Write</span><span>2&nbsp; Add photos</span><span>3&nbsp; Share the link</span></div>
  <p class="note"><a href="#/privacy">Privacy</a></p></div>`;
}

/* C2 auth */
function auth() {
  let mode = 'signup';
  const draw = () => { app.innerHTML = `<div class="fade"><p class="eyebrow">Your letters</p>
    <h2>${mode === 'signup' ? 'Create your account' : 'Welcome back'}</h2>
    <p class="sub">Your draft comes with you. An account is only needed to save and publish.</p>
    <div class="card">${mode === 'signup' ? '<label>Your name (optional)</label><input id="name" autocomplete="name" placeholder="e.g. Amara O.">' : ''}
    <label>Email</label><input id="email" type="email" autocomplete="email">
    <label>Password</label><input id="pass" type="password" autocomplete="${mode==='signup'?'new-password':'current-password'}">
    <p class="err" id="err"></p>
    <button class="btn" id="go">${mode === 'signup' ? 'Sign up' : 'Log in'}</button>
    <p class="note">${mode === 'signup' ? 'Already have an account?' : 'New here?'}
      <a href="#" id="swap">${mode === 'signup' ? 'Log in' : 'Sign up'}</a> · <a href="#/privacy">Privacy</a></p></div></div>`;
    $('#swap').onclick = e => { e.preventDefault(); mode = mode === 'signup' ? 'login' : 'signup'; draw(); };
    $('#go').onclick = async () => {
      try { const d = await api('auth/' + mode, { method: 'POST', body: { email: $('#email').value, password: $('#pass').value,
          name: $('#name') ? $('#name').value : undefined } });
        me = { email: d.email, name: d.name || null };
        location.hash = localStorage.getItem('draft') ? '#/write' : '#/dashboard';
      } catch (e) { $('#err').textContent = e.message; }
    };
  }; draw();
}

/* C3 dashboard */
async function dashboard() {
  if (!me) return location.hash = '#/auth';
  app.innerHTML = '<p class="sub">Loading your letters…</p>';
  const { letters } = await api('letters');
  app.innerHTML = `<div class="fade"><div class="topbar"><p class="eyebrow">My letters</p>
    <button class="btn small ghost" id="out">Log out</button></div>
    <h2>Letters ${letters.length ? '' : 'waiting to be written'}</h2>
    ${letters.length ? letters.map(l => `<div class="card letter-card" data-id="${l.id}">
      <div><strong>${esc(l.recipient || 'Untitled letter')}</strong><br>
      <span class="pill ${l.status}">${l.status}</span>
      <span class="note">${l.openedAt ? 'Opened ' + new Date(l.openedAt).toLocaleDateString() : 'Updated ' + new Date(l.updatedAt).toLocaleDateString()}</span></div>
      <span>→</span></div>`).join('')
    : `<div class="card" style="text-align:center">${envelope('Nothing here yet')}
       <p class="sub">No letters yet. Your first one takes a few minutes.</p></div>`}
    <a class="btn" href="#/write">Write a letter</a>
    ${me.admin ? '<p class="note"><a href="#/admin">Admin: stats, accounts &amp; reports</a></p>' : ''}
    <p class="note"><a href="#/privacy">Privacy</a> · <a href="#" id="delacct">Delete account</a></p></div>`;
  document.querySelectorAll('.letter-card').forEach(c => c.onclick = () => location.hash = '#/edit/' + c.dataset.id);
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
    letter = (await api('letters')).letters.find(l => l.id === letterId);
    if (!letter) return location.hash = '#/dashboard';
  } else {
    letter = JSON.parse(localStorage.getItem('draft') || 'null') ||
      { recipient:'', nicknames:[], greeting:'', body:'', signature:'', photos:[], hasPin:false };
  }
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
  };
  async function save(showMsg = true) {
    collect();
    if (!me) { localStorage.setItem('draft', JSON.stringify(letter)); return; }
    const pin = $('#pin') ? $('#pin').value : undefined;
    const body = { ...letter, pin: pin === '' ? undefined : pin };
    const d = letter.id ? await api('letters/' + letter.id, { method: 'PUT', body })
                        : await api('letters', { method: 'POST', body });
    letter = d.letter; localStorage.removeItem('draft');
    if (showMsg && $('#saved')) $('#saved').textContent = '✓ Saved · now';
  }
  const autosave = () => { collect();
    if (!me) localStorage.setItem('draft', JSON.stringify(letter));
    clearTimeout(saveTimer); saveTimer = setTimeout(() => save().catch(()=>{}), 900);
    if ($('#saved')) $('#saved').textContent = 'Saving…'; };

  function draw() {
    const head = `<p class="eyebrow">Step ${step+1} of 5 · ${steps[step]}</p>
      <div class="progress">${steps.map((_,i)=>`<i class="${i<=step?'on':''}"></i>`).join('')}</div>`;
    let bodyHtml = '';
    if (step === 0) bodyHtml = `<h2>Who is it for?</h2><div class="card">
      <label>Their name</label><input id="recipient" value="${esc(letter.recipient)}" placeholder="e.g. Amara">
      <label>Nicknames they might type (comma separated)</label>
      <input id="nicknames" value="${esc((letter.nicknames||[]).join(', '))}" placeholder="e.g. Ama, Amara O.">
      <p class="note">Checked on the server. Capitals and extra spaces are ignored.</p>
      <label>Optional 4-digit PIN ${letter.hasPin ? '(one is set — type a new one to change)' : ''}</label>
      <input id="pin" inputmode="numeric" maxlength="4" placeholder="Leave blank for no PIN"></div>`;
    if (step === 1) bodyHtml = `<h2>Write your letter</h2><p class="note" id="saved">${me?'✓ Saved':'Draft saved on this device'}</p>
      <div class="card"><label>Greeting</label><input id="greeting" value="${esc(letter.greeting)}" placeholder="Dearest Amara,">
      <label>Your letter</label><textarea id="body" rows="12" placeholder="Some years leave quietly…">${esc(letter.body)}</textarea>
      <label>Signature</label><input id="signature" value="${esc(letter.signature)}" placeholder="With all my love, — H.">
      <p class="note" id="words"></p></div>`;
    if (step === 2) bodyHtml = `<h2>Photos &amp; notes</h2><p class="sub"><strong>Photos are optional.</strong> Add 0 to 5 Polaroids — you can continue with none, one, or any number up to five.</p>
      <div id="photos">${(letter.photos||[]).map((p,i)=>`<div class="photo-row">
        <img class="thumb" src="/api/photo-owner?letter=${letter.id}&photo=${p.id}" alt="">
        <div style="flex:1"><input data-cap="${p.id}" value="${esc(p.caption)}" placeholder="Caption">
        <input data-note="${p.id}" value="${esc(p.note)}" placeholder="Note on the back"></div>
        <button class="icon-btn" data-up="${i}">↑</button><button class="icon-btn" data-down="${i}">↓</button>
        <button class="icon-btn" data-del="${p.id}">×</button></div>`).join('')}</div>
      ${!me ? '<p class="note">Photos are optional. Sign up to add photos — or continue without any; your words are saved on this device.</p>' :
        (letter.photos||[]).length < 5 ? `<div class="card" style="text-align:center">
        <label class="btn ghost" for="file">Add a photo — optional (${(letter.photos||[]).length} of 5)</label>
        <input id="file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden>
        <p class="note">JPG, PNG, WebP or GIF · under 5 MB</p>
        <div class="bar" id="barwrap" hidden><i id="bar"></i></div><p class="err" id="perr"></p></div>` : '<p class="note">Five photos added — that is the full board.</p>'}`;
    if (step === 3) bodyHtml = `<h2>Preview as recipient</h2>${envelope('For ' + (letter.recipient||'…'))}
      <div class="paper"><div class="greet">${esc(letter.greeting)}</div>\n${esc(letter.body)}\n<div class="sig">${esc(letter.signature)}</div></div>
      ${(letter.photos||[]).length ? `<div class="board">${(letter.photos||[]).map(p=>`<figure class="polaroid">
        <img src="/api/photo-owner?letter=${letter.id}&photo=${p.id}" alt=""><figcaption>${esc(p.caption)}</figcaption></figure>`).join('')}</div>`
        : '<p class="note">No photos added — that is fine. You can still publish this letter.</p>'}`;
    if (step === 4) bodyHtml = `<h2>Publish &amp; share</h2><div class="card" style="text-align:center">
      ${envelope('Sealed and ready')}
      <p class="sub">One private, unguessable link. Only ${esc(letter.recipient||'they')} can open it${letter.hasPin?' with the PIN':''}.</p>
      <p class="err" id="err"></p><div id="linkbox"></div>
      <button class="btn" id="publish">${letter.published?'Publish a fresh link':'Publish letter'}</button>
      <p class="note">Share the PIN separately, never in the same message as the link.</p></div>
      ${letter.id ? '<button class="btn danger" id="delletter">Delete this letter</button>' : ''}`;
    app.innerHTML = `<div class="fade">${head}${bodyHtml}
      <div class="row editor-nav">
      ${step>0?'<button class="btn ghost" id="back">← Back</button>':''}
      ${step<4?`<button class="btn" id="next">${!me && step===3 ? 'Sign up to publish'
        : step===2 ? ((letter.photos||[]).length === 0 ? 'Skip photos — continue →'
          : `Continue with ${(letter.photos||[]).length} photo${(letter.photos||[]).length===1?'':'s'} →`)
        : 'Continue →'}</button>`:''}
      </div><p class="note"><a href="#/${me?'dashboard':''}">${me?'My letters':'Home'}</a></p></div>`;
    app.querySelectorAll('input,textarea').forEach(el => el.oninput = autosave);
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
    if ($('#file')) $('#file').onchange = upload;
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      letter = (await api(`letters/${letter.id}/photos/${b.dataset.del}`, {method:'DELETE'})).letter; draw(); });
    const move = async (i,d) => { const ps=[...letter.photos]; const j=i+d; if(j<0||j>=ps.length)return;
      [ps[i],ps[j]]=[ps[j],ps[i]];
      ps.forEach(p=>{ p.caption=document.querySelector(`[data-cap="${p.id}"]`).value;
                      p.note=document.querySelector(`[data-note="${p.id}"]`).value; });
      letter=(await api('letters/'+letter.id,{method:'PUT',body:{photos:ps}})).letter; draw(); };
    document.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>move(+b.dataset.up,-1));
    document.querySelectorAll('[data-down]').forEach(b=>b.onclick=()=>move(+b.dataset.down,1));
    document.querySelectorAll('[data-cap],[data-note]').forEach(el=>el.onchange=async()=>{
      const ps=letter.photos.map(p=>({id:p.id,
        caption:document.querySelector(`[data-cap="${p.id}"]`).value,
        note:document.querySelector(`[data-note="${p.id}"]`).value}));
      letter=(await api('letters/'+letter.id,{method:'PUT',body:{photos:ps}})).letter; });
    if ($('#publish')) $('#publish').onclick = async () => {
      try { await save(false);
        const { token } = await api(`letters/${letter.id}/publish`, { method:'POST' });
        const link = location.origin + '/#/l/' + token;
        $('#linkbox').innerHTML = `<input id="link" readonly value="${link}">
          <div class="row"><button class="btn small" id="copy">Copy link</button>
          <a class="btn small ghost" target="_blank" href="https://wa.me/?text=${encodeURIComponent('A letter arrived for you: '+link)}">WhatsApp</a>
          <a class="btn small ghost" href="sms:?&body=${encodeURIComponent('A letter arrived for you: '+link)}">Messages</a></div>`;
        $('#copy').onclick = async () => { await navigator.clipboard.writeText(link); $('#copy').textContent='Copied ✓'; };
      } catch(e) { $('#err').textContent = e.message; }
    };
    if ($('#delletter')) $('#delletter').onclick = async () => {
      if (confirm('Delete this letter and its photos? The link will stop working.')) {
        await api('letters/'+letter.id,{method:'DELETE'}); location.hash='#/dashboard'; } };
  }
  function upload(e) {
    const file = e.target.files[0]; if (!file) return;
    const fail = m => { $('#perr').textContent = m; };
    if (!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)) return fail('Only JPG, PNG, WebP or GIF photos.');
    if (file.size > 5*1024*1024) return fail('That photo is over 5 MB. Choose a smaller one.');
    const reader = new FileReader();
    reader.onload = () => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/letters/${letter.id}/photos`);
      xhr.setRequestHeader('Content-Type','application/json');
      $('#barwrap').hidden = false;
      xhr.upload.onprogress = ev => { if (ev.lengthComputable) $('#bar').style.width = (ev.loaded/ev.total*100)+'%'; };
      xhr.onload = () => { const d = JSON.parse(xhr.responseText||'{}');
        if (xhr.status===200) { letter=d.letter; draw(); } else fail(d.error||'Upload failed. Try again.'); };
      xhr.onerror = () => fail('Upload failed. Check your connection and retry.');
      xhr.send(JSON.stringify({ data: reader.result }));
    };
    reader.readAsDataURL(file);
  }
  draw();
}

/* C10 privacy */
function privacy() {
  app.innerHTML = `<div class="fade"><p class="eyebrow">Privacy</p><h2>Your letters stay yours</h2>
  ${[['Only you','Each account can reach only its own letters and photos. This is enforced on the server for every request.'],
     ['Private photos','Photos are stored privately. Recipients see them through signed links that expire after one hour, issued only after the name and PIN check passes.'],
     ['Name & PIN check','The recipient name and PIN are checked on the server before any letter content is sent. PINs are hashed, never stored in plain text, and repeated wrong tries lock the letter for a while.'],
     ['Unguessable links','Every published letter gets a long random link. Anyone with the link still needs the recipient name (and PIN, if set).'],
     ['Reports','Recipients can report a letter. Reports go to the admin for review.'],
     ['Admin & support','For support and abuse prevention, the admin can see account details: your name (if you gave one), email, when you joined, when you were last active, and how many letters you have created, published and had opened. The admin view never shows your letter content, who your letters are for, or any PIN or password.'],
     ['Analytics','We count visits in aggregate to see if the site is being used: Vercel Web Analytics (privacy-friendly, no cookies, no cross-site tracking) plus our own counter that stores only a daily visit total — no IP address, device details, email or letter content is stored for analytics.'],
     ['Deletion','Delete a letter or your whole account any time — photos and links are removed with it.']]
    .map(([t,b])=>`<div class="card"><strong>${t}</strong><p class="sub" style="text-align:left">${b}</p></div>`).join('')}
  <a class="btn ghost" href="#/">Back</a></div>`;
}

/* admin stats + accounts + reports (counts and account details only,
   never letter content, recipient, PIN or password) */
async function admin() {
  try {
    const [{ stats }, { accounts }, { reports }] = await Promise.all(
      [api('admin/stats'), api('admin/accounts'), api('admin/reports')]);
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
      <p class="note">Pageviews/referrers: Vercel dashboard → end-of-year-letters → Analytics.</p>
      <h2>Accounts (${accounts.length})</h2>
      ${accounts.length ? accounts.map(a => `<div class="card">
        <strong>${a.name ? esc(a.name) : esc(a.email.split('@')[0]) + ' <span class="note">(no name given)</span>'}</strong><br>
        <span class="sub" style="text-align:left">${esc(a.email)}</span>
        <p class="note">Joined ${fmtDate(a.joinedAt)} · Last active ${fmtDate(a.lastActiveAt)}<br>
        ${a.letters} letter${a.letters === 1 ? '' : 's'} · ${a.published} published · ${a.opened} opened</p></div>`).join('')
        : '<p class="sub">No accounts yet.</p>'}
      <p class="note">Account names/emails are visible to the admin only, for support and abuse
      prevention. Letter content, recipients and PINs are never shown here.</p>
      <h2>Reports</h2>${reports.length ? reports.map(r=>`<div class="card">
      <strong>${new Date(r.createdAt).toLocaleString()}</strong><p>${esc(r.reason)}</p>
      <p class="note">Letter ${esc(r.letterId)}</p></div>`).join('') : '<p class="sub">No reports. 🎉</p>'}
      <a class="btn ghost" href="#/dashboard">Back</a></div>`;
  } catch(e) { app.innerHTML = `<p class="err">${esc(e.message)}</p><a class="btn ghost" href="#/">Home</a>`; }
}

/* R1–R7 recipient */
async function recipient(token) {
  app.innerHTML = '<p class="sub">Checking the post…</p>';
  let meta;
  try { meta = await api('open/' + token); }
  catch(e) { app.innerHTML = `<h2>Nothing in the post</h2><p class="sub">${esc(e.message)}</p>
    <a class="btn" href="#/write">Write your own letter</a>`; return; }
  app.innerHTML = `<div class="fade"><p class="eyebrow">A letter for you</p>
    <h1>Something arrived in the post.</h1>
    <p class="sub">Enter your name to break the seal.</p>
    ${envelope('Sealed')}
    <label>Your name</label><input id="rname" autocomplete="name" placeholder="Your name">
    ${meta.hasPin ? '<label>PIN (4 digits)</label><input id="rpin" inputmode="numeric" maxlength="4" placeholder="PIN">' : ''}
    <p class="err" id="err"></p>
    <button class="btn" id="open">Open my letter</button>
    <p class="note">Private · only opened with your name${meta.hasPin?' and PIN':''}.</p></div>`;
  $('#open').onclick = async () => {
    try {
      const data = await api('open/' + token, { method:'POST',
        body: { name: $('#rname').value, pin: $('#rpin') ? $('#rpin').value : '' } });
      const env = $('#env'); env.parentElement.classList.add('opening');
      setTimeout(() => showLetter(token, data), reduced ? 60 : 2500); // R3: crack → flap → letter out
    } catch(e) { // R2 shake + friendly retry
      const env = $('#env'); env.classList.remove('shake'); void env.offsetWidth; env.classList.add('shake');
      $('#err').textContent = e.message;
    }
  };
}
function showLetter(token, d) { // R4
  app.innerHTML = `<div class="fade"><p class="eyebrow">For ${esc(d.recipient)} · December 2026</p>
    <div class="paper"><div class="greet">${esc(d.greeting)}</div>\n${esc(d.body)}\n<div class="sig">${esc(d.signature)}</div></div>
    ${d.photos.length ? '<button class="btn" id="photos" style="margin-top:18px">See the photos →</button>'
                      : '<button class="btn" id="done" style="margin-top:18px">Seal it back</button>'}</div>`;
  const go = () => d.photos.length ? showBoard(token, d) : showEnd(token, d);
  ($('#photos') || $('#done')).onclick = go;
}
function showBoard(token, d) { // R5 + R6
  app.innerHTML = `<div class="fade"><p class="eyebrow">The photo board</p><h2>Tap a photo to flip it</h2>
    <div class="board">${d.photos.map((p,i)=>`<figure class="polaroid" data-i="${i}" style="animation-delay:${i*120}ms">
      <img src="${p.url}" alt=""><figcaption>${esc(p.caption)}</figcaption></figure>`).join('')}</div>
    <button class="btn" id="done">Seal it back</button></div>`;
  document.querySelectorAll('.polaroid').forEach(el => el.onclick = () => flipPhoto(token, d, +el.dataset.i));
  $('#done').onclick = () => showEnd(token, d);
}
function flipPhoto(token, d, i) {
  const p = d.photos[i];
  app.innerHTML = `<div class="fade"><div class="flip" id="flip"><div class="flip-inner">
    <div class="face"><img src="${p.url}" alt=""><p class="sig" style="text-align:center">${esc(p.caption)}</p></div>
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
  app.innerHTML = `<div class="fade"><p class="eyebrow">Sealed again</p><h2>Kept somewhere safe.</h2>
    ${envelope('For ' + d.recipient)}
    <button class="btn" id="replay">Replay</button>
    <a class="btn ghost" href="#/write" style="margin-top:10px">Write your own letter</a>
    <p class="note"><a href="#" id="report">Report this letter</a></p></div>`;
  $('#replay').onclick = () => showLetter(token, d);
  $('#report').onclick = async e => { e.preventDefault();
    const reason = prompt('Tell the admin what is wrong with this letter:');
    if (reason) { await api(`open/${token}/report`, { method:'POST', body:{ reason } });
      alert('Thank you — the report was sent to the admin.'); } };
}
boot();
