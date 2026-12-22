// Keeps the last build on the device so the game opens with no internet. The build fills in the
// two names below (see vite.config.ts).
const CACHE = `shooty-${__BUILD__}`;
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  // All or nothing: a half-saved copy never takes over.
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('shooty-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** The page itself: the newest from the web, or the saved copy if that fails or drags on. */
async function page(req) {
  const saved = async () => (await caches.match('./', { cacheName: CACHE, ignoreVary: true })) ?? Response.error();
  const web = fetch(req).then((r) => (r.ok ? r : saved()), saved);
  const slow = new Promise((done) => setTimeout(done, 4000)).then(async () => (await caches.match('./', { cacheName: CACHE, ignoreVary: true })) ?? web);
  return Promise.race([web, slow]);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // The update check always goes to the web.
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/version.json')) return;
  if (e.request.mode === 'navigate') e.respondWith(page(e.request));
  else e.respondWith(caches.match(e.request, { cacheName: CACHE, ignoreSearch: true, ignoreVary: true }).then((r) => r ?? fetch(e.request)));
});
