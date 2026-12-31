// Všetko si uloží pri prvom otvorení, potom funguje bez internetu. Nová verzia sa stiahne celá naraz.
const V = 'bc691802133c', C = 'kucharka-' + V;
const SUBORY = ['./', 'app.js?v=' + V, 'pristup.js?v=' + V, 'kucharka.enc?v=' + V, 'outfit.woff2', 'outfit-ext.woff2', 'manifest.webmanifest', 'ikona-180.png', 'ikona-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(SUBORY.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('kucharka-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(C).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request)).then(r => r || fetch(e.request)));
});
