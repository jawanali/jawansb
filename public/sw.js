/* THE OFFLINE HELPER (a "service worker"): the browser runs this beside the site and lets it keep copies of the site's own
   files (the page, app.js, the styles, the editor) so the site still opens with no internet.
   ONLINE: everything comes from the internet exactly as before; each file it gets is also kept, as a spare.
   OFFLINE: the spare copies are used instead.
   It never keeps or answers anything from /api/ or the database: your data isn't stored here (INP keeps its own
   read-only copy in the browser's storage, in app.js: offSnapSave). The libraries from cdn.jsdelivr.net have their version in
   their address, so they never change: those come from the kept copy first. */
const CACHE = 'jsb-files-v1';
const KEEP_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', ev => { self.skipWaiting(); ev.waitUntil(caches.open(CACHE).then(c => c.addAll(['/', '/app.js', '/loader.js', '/style.css', '/newsletter.js', '/manifest.webmanifest', '/icon-192.png']).catch(() => {}))); });
self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('jsb-files-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', ev => {
  const req = ev.request; if (req.method !== 'GET') return;
  const u = new URL(req.url), same = u.origin === self.location.origin;
  if (same && u.pathname.startsWith('/api/')) return;   // (never: your data and EXPRO's code)
  if (!same && !KEEP_HOSTS.includes(u.hostname)) return;   // (the database and everything else: straight through)
  const keep = res => { if (res && (res.ok || res.type === 'opaque')) { const c = res.clone(); caches.open(CACHE).then(k => k.put(req.mode === 'navigate' ? '/' : req, c)); } return res; };
  if (!same) {   // versioned libraries and fonts: the kept copy first
    ev.respondWith(caches.match(req).then(hit => hit || fetch(req).then(keep)));
    return;
  }
  // the site's own files: the internet first; the kept copy only when that fails (offline). Any page address
  // (/inp, /exp/3 ...) is the same page, kept as "/".
  ev.respondWith(fetch(req).then(keep).catch(() => caches.match(req.mode === 'navigate' ? '/' : req, {ignoreSearch: true}).then(hit => hit || Response.error())));
});
