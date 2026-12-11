/* The Laundry Clinic — offline helper.
   Keeps a copy of the app on the phone so it opens without internet.
   With internet, the newest version of the app is used. */
const VERSION = 'a579fa8416';
const CACHE = 'laundry-clinic-' + VERSION;
const FILES = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('laundry-clinic-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return; // Google calls go straight out
  if (req.mode === 'navigate') {
    // the app page: try the internet first (for updates), use the saved copy when offline or slow
    e.respondWith(new Promise(resolve => {
      let done = false;
      const fromCache = () => caches.match('index.html').then(r => r || caches.match('./'));
      const timer = setTimeout(() => fromCache().then(r => { if (r && !done) { done = true; resolve(r); } }), 4000);
      fetch(req).then(r => {
        if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put('index.html', copy)); }
        if (!done) { done = true; clearTimeout(timer); resolve(r); }
      }).catch(() => fromCache().then(r => { if (!done) { done = true; clearTimeout(timer); resolve(r || Response.error()); } }));
    }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
