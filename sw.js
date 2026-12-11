// Service worker: keeps the app shell available offline and loading fast.
// API calls (POST to Apps Script) always go to the network and are never cached.
const CACHE = 'sg-app-v38';
const FONTS = 'sg-fonts-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== FONTS).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const host = new URL(req.url).hostname;
  // Console theme fonts: cache-first so the look holds offline.
  if (host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => { c.put(req, res.clone()); return res; }))));
    return;
  }
  if (new URL(req.url).origin !== self.location.origin) return;
  // Contract signing page: never cached (its link carries a private token).
  if (new URL(req.url).pathname.indexOf('/sign') === 0) return;
  // Band onboarding checklist: never cached either (private token).
  if (new URL(req.url).pathname.indexOf('/onboard') === 0) return;
  // Network first so updates show up right away; fall back to the cached shell offline.
  e.respondWith(
    fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
  );
});

// Push notifications (Nov 28): show the alert, and open the right screen when it's tapped.
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (err) { m = { title: 'Stage Garrett', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Stage Garrett', {
    body: m.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png',
    tag: m.tag || undefined, renotify: !!m.tag, silent: !!m.silent, timestamp: m.ts || Date.now(),
    data: { url: m.url || '/' }
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => c.url.indexOf(self.registration.scope) === 0);
    if (open) { open.postMessage({ type: 'sg-open', url }); return open.focus(); }
    return self.clients.openWindow(url);
  }));
});
