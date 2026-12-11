const C='karman-v5';
const F=['./','index.html','admin.html','core.js','style.css','manifest.json','favicon.svg','favicon-32.png','icon-192.png','icon-512.png',
'img/icon.jpg','img/logo.webp','img/basic-wash.jpg','img/premium-wash.jpg','img/basic-dry.jpg','img/premium-dry.jpg','img/ceramic.jpg','img/ppf.jpg','img/paint.jpg',
'img/hero-premium-wash.jpg','img/hero-ceramic.jpg','img/hero-ppf.jpg','img/hero-paint.jpg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
// Network first (so updates arrive), cached copy when offline. Google sync calls are never cached.
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||!r.url.startsWith(self.location.origin))return;
 e.respondWith(fetch(r).then(n=>{const c=n.clone();caches.open(C).then(x=>x.put(r,c));return n}).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))))});
