// Privacy-friendly analytics: Vercel Web Analytics (no cookies) + own
// aggregate visit counter (one count per browser session, no identifiers).
window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
try {
  if (!sessionStorage.getItem('visit-counted')) {
    sessionStorage.setItem('visit-counted', '1');
    fetch('/api/visit', { method: 'POST', keepalive: true }).catch(() => {});
  }
} catch (e) { /* private mode: skip counter */ }
