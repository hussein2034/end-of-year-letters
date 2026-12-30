// Permanent Admin summary index.
//
// Admin used to scan every user/letter/profile/report document (one
// Supabase RPC each, ~900 and growing) on every load/refresh, so it hung
// or timed out as accounts grew. This index is ADDITIVE ONLY: it never
// touches existing user/letter/profile/report documents, links or data.
// It stores only the summary Admin already showed (totals + account
// name/email/joined/last-active/letter-count rows + report rows; never
// letter content, recipients, photos or hashes) in a few JSON documents
// in the same store:
//
//   admin-index/meta.json            totals + visits-by-day + internals
//   admin-index/accounts/<0-31>.json account rows, sharded by uid hash
//   admin-index/reports.json         report rows
//
// Mutations (signup, login, letter create/publish/revoke/open/delete,
// photos, reports, visits, profile/username, business send, account
// deletion) update the summary incrementally. Admin reads only these
// summary documents (paginated accounts) — never the source collections.
//
// Drift safety: summary writes are read-modify-write, so a rare race can
// lose an increment. Every Admin read self-checks cheaply (collection
// list lengths = 1 RPC each, plus row-sum checks); on drift the page
// still renders instantly from the summary and a full rebuild runs in
// the background (throttled), on manual Refresh, and daily via cron.
// A rebuild is also the one-time backfill: it scans the source
// collections once, writes the summary, and reports counts before
// (scan) vs after (index) so equality is verifiable.
const crypto = require('crypto');

const SHARDS = 32;
const META_PATH = 'admin-index/meta.json';
const REPORTS_PATH = 'admin-index/reports.json';
const shardPath = n => `admin-index/accounts/${n}.json`;
const shardOf = uid =>
  parseInt(crypto.createHash('sha256').update(String(uid)).digest('hex').slice(0, 8), 16) % SHARDS;

module.exports = function createAdminIndex(store, { isPublished, mapLimit }) {
  const bucketOf = l => (l.openedAt ? 'opened' : isPublished(l) ? 'published' : 'draft');
  const snapOf = l => l ? {
    bucket: bucketOf(l), published: isPublished(l), opened: !!l.openedAt,
    photos: (l.photos || []).length,
  } : null;

  async function readMeta() {
    try { return await store.getJSON(META_PATH); } catch (e) { return null; }
  }
  // Best-effort: an index failure must never fail the user's action.
  // Drift is detected on Admin read and repaired by rebuild.
  async function apply(label, fn) {
    try { await fn(); }
    catch (e) { console.error('admin-index update failed', label, e && e.message); }
  }
  async function updateMeta(fn) {
    const meta = await readMeta();
    if (!meta) return false; // not backfilled yet; rebuild captures current state
    fn(meta);
    meta.updatedAt = Date.now();
    await store.putJSON(META_PATH, meta);
    return true;
  }
  async function updateRow(uid, fn, createRow) {
    if (!uid) return false;
    const path = shardPath(shardOf(uid));
    const doc = await store.getJSON(path).catch(() => null) || { rows: {} };
    doc.rows = doc.rows || {};
    let row = doc.rows[uid];
    if (!row) {
      if (!createRow) return false;
      row = createRow;
    }
    fn(row);
    doc.rows[uid] = row;
    await store.putJSON(path, doc);
    return true;
  }
  async function markDirty() {
    await updateMeta(meta => { meta.internal = meta.internal || {}; meta.internal.dirtyAt = Date.now(); });
  }

  // ---- incremental hooks (called after the source write succeeds) ----
  const hooks = {
    signup(user) {
      return apply('signup', async () => {
        const built = await updateMeta(meta => {
          meta.stats.users++; meta.internal.accountsTotal++;
        });
        if (!built) return;
        await updateRow(user.id, () => {}, {
          uid: user.id, name: user.displayName || null, email: user.email,
          joinedAt: user.createdAt || null, lastActiveAt: user.lastActiveAt || null,
          letters: 0, published: 0, opened: 0,
        });
      });
    },
    login(user) {
      return apply('login', async () => {
        if (!await readMeta()) return;
        const ok = await updateRow(user.id, row => { row.lastActiveAt = user.lastActiveAt; });
        if (!ok) await markDirty();
      });
    },
    accountName(uid, name) {
      return apply('accountName', async () => {
        if (!await readMeta()) return;
        const ok = await updateRow(uid, row => { row.name = name || null; });
        if (!ok) await markDirty();
      });
    },
    // Generic letter transition: before/after snapshots (null = absent).
    // Covers create, publish, revoke, open, photo add/remove, delete,
    // anonymous direct copies and business letters (via counts variant).
    letterChanged(ownerId, before, after) {
      return apply('letterChanged', async () => {
        const built = await updateMeta(meta => {
          const s = meta.stats;
          if (!before && after) s.letters++;
          if (before && !after) s.letters--;
          if (before) s[before.bucket]--;
          if (after) s[after.bucket]++;
          s.photos += (after ? after.photos : 0) - (before ? before.photos : 0);
          meta.internal.publishedTotal +=
            (after && after.published ? 1 : 0) - (before && before.published ? 1 : 0);
          if (!ownerId) { // orphan letter: keep row-sum checks honest
            meta.internal.orphanLetters += (after ? 1 : 0) - (before ? 1 : 0);
            meta.internal.orphanOpened +=
              (after && after.opened ? 1 : 0) - (before && before.opened ? 1 : 0);
          }
        });
        if (!built || !ownerId) return;
        const ok = await updateRow(ownerId, row => {
          row.letters += (after ? 1 : 0) - (before ? 1 : 0);
          row.published += (after && after.published ? 1 : 0) - (before && before.published ? 1 : 0);
          row.opened += (after && after.opened ? 1 : 0) - (before && before.opened ? 1 : 0);
        });
        if (!ok) await markDirty();
      });
    },
    // Aggregate variant for business sends (n published letters at once).
    lettersPublished(ownerId, n, photosEach) {
      if (!n) return Promise.resolve();
      return apply('lettersPublished', async () => {
        const built = await updateMeta(meta => {
          meta.stats.letters += n; meta.stats.published += n;
          meta.stats.photos += n * (photosEach || 0);
          meta.internal.publishedTotal += n;
        });
        if (!built) return;
        const ok = await updateRow(ownerId, row => {
          row.letters += n; row.published += n;
        });
        if (!ok) await markDirty();
      });
    },
    reportAdded(report) {
      return apply('reportAdded', async () => {
        const built = await updateMeta(meta => { meta.stats.reports++; });
        if (!built) return;
        const doc = await store.getJSON(REPORTS_PATH).catch(() => null) || { reports: [] };
        doc.reports = [report, ...(doc.reports || []).filter(r => r.id !== report.id)]
          .sort((a, b) => b.createdAt - a.createdAt);
        await store.putJSON(REPORTS_PATH, doc);
      });
    },
    reportsRemovedForLetter(letterId, removedCount) {
      if (!removedCount) return Promise.resolve();
      return apply('reportsRemoved', async () => {
        const built = await updateMeta(meta => { meta.stats.reports -= removedCount; });
        if (!built) return;
        const doc = await store.getJSON(REPORTS_PATH).catch(() => null);
        if (doc) {
          doc.reports = (doc.reports || []).filter(r => r.letterId !== letterId);
          await store.putJSON(REPORTS_PATH, doc);
        }
      });
    },
    visit(day) {
      return apply('visit', async () => {
        await updateMeta(meta => {
          meta.stats.visits++;
          meta.visitsByDay = meta.visitsByDay || {};
          meta.visitsByDay[day] = (meta.visitsByDay[day] || 0) + 1;
        });
      });
    },
    profileCreated() {
      return apply('profileCreated', async () => {
        await updateMeta(meta => {
          meta.stats.usernames.profiles++;
          meta.stats.usernames.publicProfiles++; // default visibility public
        });
      });
    },
    profileVisibility(wasPublic, isPublic) {
      if (wasPublic === isPublic) return Promise.resolve();
      return apply('profileVisibility', async () => {
        await updateMeta(meta => {
          meta.stats.usernames.publicProfiles += isPublic ? 1 : -1;
        });
      });
    },
    usernameClaimed(hadUsernameBefore) {
      // First claim: +1 registered, +1 profiles-with-username.
      // Rename: old name released + new name registered = net 0.
      if (hadUsernameBefore) return Promise.resolve();
      return apply('usernameClaimed', async () => {
        await updateMeta(meta => {
          meta.stats.usernames.registered++;
          meta.stats.usernames.profilesWithUsername++;
        });
      });
    },
    accountDeleted(uid, prof) {
      return apply('accountDeleted', async () => {
        const built = await updateMeta(meta => {
          meta.stats.users--; meta.internal.accountsTotal--;
          if (prof) {
            meta.stats.usernames.profiles--;
            if (prof.visibility === 'public') meta.stats.usernames.publicProfiles--;
            if (prof.username) {
              meta.stats.usernames.registered--;
              meta.stats.usernames.profilesWithUsername--;
            }
          }
        });
        if (!built) return;
        const path = shardPath(shardOf(uid));
        const doc = await store.getJSON(path).catch(() => null);
        if (doc && doc.rows && doc.rows[uid]) {
          delete doc.rows[uid];
          await store.putJSON(path, doc);
        }
      });
    },
  };

  // ---- full scan (backfill / reconcile). Source docs are only read. ----
  async function scan() {
    const [visitPaths, userPaths, letterPaths, reportPaths, unamePaths, profPaths] =
      await Promise.all(['stats/visits/', 'users/', 'letters/', 'reports/', 'usernames/', 'profiles/']
        .map(x => store.list(x)));
    const safeGet = async x => {
      try { return await store.getJSON(x); }
      catch (e) { try { return await store.getJSON(x); } catch (e2) { return null; } }
    };
    const groups = { visits: visitPaths, users: userPaths, letters: letterPaths,
      reports: reportPaths, profiles: profPaths };
    const jobs = Object.entries(groups).flatMap(([k, paths]) => paths.map(x => [k, x]));
    const fetched = await mapLimit(jobs, 30, ([k, x]) => safeGet(x));
    const docs = { visits: [], users: [], letters: [], reports: [], profiles: [] };
    let missing = 0;
    jobs.forEach(([k], i) => { if (fetched[i]) docs[k].push(fetched[i]); else missing++; });

    const visitsByDay = {}; let visits = 0;
    for (const v of docs.visits) if (v && v.day) { visitsByDay[v.day] = v.count || 0; visits += v.count || 0; }
    let letters = 0, draft = 0, published = 0, opened = 0, photos = 0, publishedTotal = 0;
    const counts = {};
    for (const l of docs.letters) {
      if (!l) continue;
      letters++; photos += (l.photos || []).length;
      if (l.openedAt) opened++; else if (isPublished(l)) published++; else draft++;
      if (isPublished(l)) publishedTotal++;
      if (l.ownerId) {
        const c = counts[l.ownerId] || (counts[l.ownerId] = { letters: 0, published: 0, opened: 0 });
        c.letters++; if (isPublished(l)) c.published++; if (l.openedAt) c.opened++;
      }
    }
    let profilesWithUsername = 0, publicProfiles = 0;
    for (const pr of docs.profiles) {
      if (!pr) continue;
      if (pr.username) profilesWithUsername++;
      if (pr.visibility === 'public') publicProfiles++;
    }
    const rows = docs.users.filter(a => a && a.email && a.id).map(a => {
      const c = counts[a.id] || { letters: 0, published: 0, opened: 0 };
      return { uid: a.id, name: a.displayName || null, email: a.email,
        joinedAt: a.createdAt || null, lastActiveAt: a.lastActiveAt || null,
        letters: c.letters, published: c.published, opened: c.opened };
    });
    const rowLetters = rows.reduce((n, r) => n + r.letters, 0);
    const rowOpened = rows.reduce((n, r) => n + r.opened, 0);
    const reports = docs.reports.filter(Boolean).sort((a, b) => b.createdAt - a.createdAt);
    const stats = { visits, users: userPaths.length, letters, draft, published, opened,
      photos, reports: reportPaths.length,
      usernames: { registered: unamePaths.length, profiles: profPaths.length,
        profilesWithUsername, publicProfiles } };
    const internal = { accountsTotal: rows.length, publishedTotal,
      orphanLetters: letters - rowLetters, orphanOpened: opened - rowOpened, dirtyAt: 0 };
    return { stats, visitsByDay, rows, reports, internal, missing,
      listLengths: { users: userPaths.length, letters: letterPaths.length,
        reports: reportPaths.length, usernames: unamePaths.length, profiles: profPaths.length } };
  }

  async function rebuild() {
    const before = await scan();
    const shards = Array.from({ length: SHARDS }, () => ({ rows: {} }));
    for (const row of before.rows) shards[shardOf(row.uid)].rows[row.uid] = row;
    await mapLimit(shards, 16, (doc, i) => store.putJSON(shardPath(i), doc));
    await store.putJSON(REPORTS_PATH, { reports: before.reports });
    const meta = { version: 1, builtAt: Date.now(), updatedAt: Date.now(),
      stats: before.stats, visitsByDay: before.visitsByDay,
      internal: before.internal, missing: before.missing };
    await store.putJSON(META_PATH, meta); // meta last = commit marker
    // Counts after: re-read the summary we just wrote and total it, so
    // before (source scan) vs after (index) equality is proven, not assumed.
    const afterRows = await readAllRows();
    const after = {
      users: meta.stats.users, accounts: afterRows.length,
      letters: meta.stats.letters, draft: meta.stats.draft,
      published: meta.stats.published, opened: meta.stats.opened,
      photos: meta.stats.photos, reports: meta.stats.reports,
      rowLetters: afterRows.reduce((n, r) => n + r.letters, 0),
      rowOpened: afterRows.reduce((n, r) => n + r.opened, 0),
    };
    const beforeCounts = {
      users: before.stats.users, accounts: before.rows.length,
      letters: before.stats.letters, draft: before.stats.draft,
      published: before.stats.published, opened: before.stats.opened,
      photos: before.stats.photos, reports: before.stats.reports,
      rowLetters: before.rows.reduce((n, r) => n + r.letters, 0),
      rowOpened: before.rows.reduce((n, r) => n + r.opened, 0),
    };
    return { meta, rows: afterRows, reports: before.reports,
      index: { builtAt: meta.builtAt, missing: before.missing,
        before: beforeCounts, after,
        countsMatch: JSON.stringify(beforeCounts) === JSON.stringify(after) } };
  }

  async function readAllRows() {
    const docs = await mapLimit(
      Array.from({ length: SHARDS }, (_, i) => i), 32,
      i => store.getJSON(shardPath(i)).catch(() => null));
    const rows = [];
    for (const doc of docs) if (doc && doc.rows) rows.push(...Object.values(doc.rows));
    rows.sort((a, b) => (b.joinedAt || 0) - (a.joinedAt || 0) ||
      String(a.email).localeCompare(String(b.email)));
    return rows;
  }

  function shapeStats(meta, geo) {
    const byDay = meta.visitsByDay || {};
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
    return { ...meta.stats,
      visitsToday: byDay[today] || 0,
      visitsLast7Days: Object.entries(byDay).sort().slice(-7)
        .map(([day, count]) => ({ day, count })),
      locations: geo };
  }

  // Read summary only. Returns null when the index has not been built.
  async function readOverview({ page, pageSize, geo }) {
    const meta = await readMeta();
    if (!meta || !meta.stats) return null;
    const [rows, reportsDoc, lengths] = await Promise.all([
      readAllRows(),
      store.getJSON(REPORTS_PATH).catch(() => null),
      Promise.all(['users/', 'letters/', 'reports/', 'usernames/', 'profiles/']
        .map(x => store.list(x).then(p => p.length).catch(() => null))),
    ]);
    const [usersLen, lettersLen, reportsLen, unameLen, profLen] = lengths;
    const s = meta.stats, internal = meta.internal || {};
    const rowLetters = rows.reduce((n, r) => n + (r.letters || 0), 0);
    const rowOpened = rows.reduce((n, r) => n + (r.opened || 0), 0);
    const drift = [];
    if (usersLen !== null && usersLen !== s.users) drift.push('users');
    if (lettersLen !== null && lettersLen !== s.letters) drift.push('letters');
    if (reportsLen !== null && reportsLen !== s.reports) drift.push('reports');
    if (unameLen !== null && unameLen !== s.usernames.registered) drift.push('usernames');
    if (profLen !== null && profLen !== s.usernames.profiles) drift.push('profiles');
    if (rows.length !== internal.accountsTotal) drift.push('accounts');
    if (rowLetters + (internal.orphanLetters || 0) !== s.letters) drift.push('rowLetters');
    if (rowOpened + (internal.orphanOpened || 0) !== s.opened) drift.push('rowOpened');
    if (internal.dirtyAt && internal.dirtyAt > (meta.builtAt || 0)) drift.push('dirty');
    if (meta.missing) drift.push('missing');
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const p = Math.min(Math.max(1, page), totalPages);
    const accounts = rows.slice((p - 1) * pageSize, p * pageSize)
      .map(({ uid, ...rest }) => rest);
    return {
      generatedAt: meta.updatedAt || meta.builtAt,
      // Render instantly; background-rebuild only when drifted and the
      // last rebuild is not fresh (throttles scans during peak signups).
      stale: drift.length > 0 && Date.now() - (meta.builtAt || 0) > 5 * 60e3,
      stats: shapeStats(meta, geo),
      accounts,
      reports: (reportsDoc && reportsDoc.reports) || [],
      pagination: { page: p, pageSize, total, totalPages, hasMore: p < totalPages },
      index: { builtAt: meta.builtAt, updatedAt: meta.updatedAt, drift },
    };
  }

  return { hooks, snapOf, rebuild, readOverview, readAllRows, readMeta, shapeStats,
    REPORTS_PATH, META_PATH, SHARDS };
};
