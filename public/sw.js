// End-of-Year Letters service worker: direct-letter push notifications only.
// No caching — the app always loads fresh from the network.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = { title: 'A letter arrived', body: 'Tap to open your inbox.', url: '/#/inbox' };
  try { if (e.data) d = { ...d, ...e.data.json() }; } catch (err) { /* keep defaults */ }
  e.waitUntil(self.registration.showNotification(d.title, {
    body: d.body,
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    tag: d.tag || 'direct-letter',
    data: { url: d.url || '/#/inbox' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/#/inbox';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin) {
        await w.focus();
        if ('navigate' in w) { try { await w.navigate(url); } catch (err) { /* focus is enough */ } }
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
