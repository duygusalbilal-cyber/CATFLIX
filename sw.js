// A shell is installed as one version. Activation waits for old tabs to close.
importScripts('./sw-shell.js');

const scope = new URL(self.registration.scope);
const prefix = 'catflix-shell:' + scope.pathname + ':';
const name = prefix + RELEASE;
const dataCache = 'catflix-data:' + scope.pathname;
const dataFiles = ['youtube', 'live', 'epg', 'sinema', 'report'];
const shell = new Set(SHELL.map((path) => new URL(path, scope).href));
const index = new URL('index.html', scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(name);
    await cache.addAll([...shell].map((url) => new Request(url, { cache: 'reload' })));
    const data = await caches.open(dataCache);
    await Promise.allSettled(dataFiles.map(async (file) => {
      const request = new Request(new URL('data/' + file + '.json', scope).href);
      if (await data.match(request)) return;
      await data.add(request);
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== name) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname) || request.headers.has('Range')) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (shell.has(url.href) || (request.mode === 'navigate' && (path === '' || path === 'index.html'))) {
    const key = request.mode === 'navigate' ? index : url.href;
    event.respondWith(caches.open(name).then(async (cache) => (await cache.match(key)) || fetch(request)));
  } else if (/^data\/[a-z]+\.json$/.test(path) && !url.search) {
    event.respondWith((async () => {
      const cache = await caches.open(dataCache);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const response = await fetch(request, { cache: 'no-cache', signal: controller.signal });
        if (!response.ok || !/json/i.test(response.headers.get('content-type') || '')) {
          return (await cache.match(request)) || response;
        }
        await cache.put(request, response.clone()).catch(() => {});
        return response;
      } catch {
        return (await cache.match(request)) || new Response('{}', {
          status: 503, headers: { 'Content-Type': 'application/json' },
        });
      } finally {
        clearTimeout(timer);
      }
    })());
  }
});
