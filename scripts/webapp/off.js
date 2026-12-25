// The service worker switched off (P06): what scripts/webApp.mjs writes to dist-web/sw.js in place of sw.js
// when WORKER is false. A browser that has the old one fetches this the next time the page is opened; it takes
// over at once, drops the copies and unregisters itself. It handles no request.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const n of await caches.keys()) if (n.startsWith('dummy-brawl-')) await caches.delete(n);
      await self.registration.unregister();
    })(),
  ),
);
