// In place of page.js's worker half when the worker is switched off (scripts/webApp.mjs, P06): the page drops
// what an earlier build installed here.
(() => {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.getRegistrations().then(
    (all) => all.forEach((r) => r.unregister()),
    () => {},
  );
  caches.keys().then(
    (all) => all.forEach((n) => n.startsWith('dummy-brawl-') && caches.delete(n)),
    () => {},
  );
})();
