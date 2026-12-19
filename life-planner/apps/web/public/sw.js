/* Life Planner service worker — offline app shell (data lives in IndexedDB, synced by the app). */
const PAGES = 'lp-pages-v1';
const STATIC = 'lp-static-v1';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll(['/offline'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![PAGES, STATIC].includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const assetUrls = (html) => [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]);

async function cachePage(path) {
  try {
    const res = await fetch(path, { credentials: 'same-origin' });
    if (!res.ok || res.redirected) return;
    const html = await res.clone().text();
    await (await caches.open(PAGES)).put(path, res);
    const st = await caches.open(STATIC);
    await Promise.all(assetUrls(html).map(async (u) => { if (!(await st.match(u))) { const r = await fetch(u); if (r.ok) await st.put(u, r); } }));
  } catch { /* offline or failed — ignore */ }
}

self.addEventListener('message', (e) => {
  if (e.data?.type === 'precache' && Array.isArray(e.data.paths)) e.waitUntil(Promise.all(e.data.paths.map(cachePage)));
  if (e.data?.type === 'clear') e.waitUntil(caches.delete(PAGES));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase & others: never cached here

  if (url.pathname.startsWith('/_next/static/') || url.pathname === '/icon.svg') {
    e.respondWith(caches.open(STATIC).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok && !res.redirected && !url.pathname.startsWith('/auth')) (await caches.open(PAGES)).put(url.pathname, res.clone());
        return res;
      } catch {
        const c = await caches.open(PAGES);
        return (await c.match(url.pathname)) || (await c.match('/offline')) || Response.error();
      }
    })());
  }
});
