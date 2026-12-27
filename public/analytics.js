// Privacy-friendly analytics: Vercel Web Analytics (no cookies) + own
// aggregate visit counter (one count per browser session, no identifiers).
window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
try {
  if (!sessionStorage.getItem('visit-counted')) {
    sessionStorage.setItem('visit-counted', '1');
    const send = () => fetch('/api/visit', { method: 'POST', keepalive: true }).catch(() => {});
    if (window.requestIdleCallback) requestIdleCallback(send, { timeout: 4000 }); else setTimeout(send, 1500);
  }
} catch (e) { /* private mode: skip counter */ }
