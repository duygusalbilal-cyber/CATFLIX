// CATFLIX service worker: her zaman önce ağdan en yeni dosyayı ister (güncellemeler anında görünür),
// ağ yoksa son kaydedilen sürümü gösterir. Yalnızca sitenin kendi dosyalarıyla ilgilenir.
const CACHE = 'catflix-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-cache' }); // ETag ile doğrular; değişmediyse hızlı 304 döner
      if (res.ok && res.type === 'basic') { const c = await caches.open(CACHE); c.put(req, res.clone()).catch(() => {}); }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: false });
      if (hit) return hit;
      throw err;
    }
  })());
});
