// The service worker of the web build on our own domain (P06). A template: scripts/webApp.mjs puts this
// build's facts in place of BUILD and writes the result to dist-web/sw.js. dist, which the two portals'
// packages are made from, never holds it.
//
// What a player gets online is always what the server has: the page is asked of the network first. The
// copies kept here are for no network, and for a page left open over a deploy, which goes on asking for
// chunks the server no longer has.
//
// - A build's copies sit in a cache of their own, and the page is put in last: a cache that holds the page
//   holds all of that build. Offline, the newest such cache is what opens.
// - The scripts carry their content's hash in their names, so a copy from any build under the asked name is
//   the right file. Two builds cannot mix.
// - No skipWaiting: a new worker waits until the old pages are closed, and only then drops their files.
// - Everything else goes past: other domains (the collector, the Bridge, the relay), anything but a GET, and
//   any address of ours not named below.

/* global BUILD */
const { version, files, page, assets, named } = BUILD;

const PREFIX = 'dummy-brawl-';
const NAME = PREFIX + version;
const ROOT = new URL('./', self.location.href).href;
/** How long a slow network keeps the player from the copy of the page. */
const PAGE_MS = 5000;
/** How many files are fetched at once behind a game that is running. */
const AT_ONCE = 4;
const ANY = { ignoreVary: true };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** One file into this build's cache, by its content's hash: whatever else answers under its name is refused. */
async function take(cache, name) {
  const url = ROOT + name;
  if (await cache.match(url, ANY)) return; // an install cut short goes on where it stopped
  const old = name.startsWith(assets) ? await caches.match(url, ANY) : undefined;
  const got = old ?? (await fetch(url, { integrity: files[name], cache: 'no-cache' }));
  if (!got.ok) throw new Error(`${name}: ${got.status}`);
  await cache.put(url, got);
}

async function fill() {
  const cache = await caches.open(NAME);
  const left = Object.keys(files);
  const some = async () => {
    for (let name = left.shift(); name; name = left.shift()) await take(cache, name);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, some));
  await cache.put(ROOT, new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
}

async function clean() {
  for (const n of await caches.keys()) if (n.startsWith(PREFIX) && n !== NAME) await caches.delete(n);
  await self.clients.claim();
}

/** The page of the newest build that is here whole. */
async function kept() {
  for (const n of (await caches.keys()).reverse()) {
    if (!n.startsWith(PREFIX)) continue;
    const got = await (await caches.open(n)).match(ROOT, ANY);
    if (got) return got;
  }
}

async function open(request) {
  const live = fetch(request);
  live.catch(() => {}); // it may still fail after the copy was given
  try {
    const got = await Promise.race([live, wait(PAGE_MS)]);
    if (got && (got.ok || got.type === 'opaqueredirect')) return got;
  } catch {
    /* no network */
  }
  return (await kept()) ?? live;
}

/** A hashed file: the copy, else the server, whose 404 is the page's to deal with (src/lazy.ts). */
const hashed = async (request) => (await caches.match(request.url, ANY)) ?? fetch(request);

/** A file that keeps its name from build to build: the server's, else the copy. */
async function plain(request, url) {
  try {
    return await fetch(request);
  } catch (e) {
    const got = await caches.match(url, ANY);
    if (got) return got;
    throw e;
  }
}

self.addEventListener('install', (e) => e.waitUntil(fill()));
self.addEventListener('activate', (e) => e.waitUntil(clean()));
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(ROOT)) return;
  const url = request.url.split(/[?#]/)[0];
  const name = url.slice(ROOT.length);
  if (request.mode === 'navigate') {
    if (name === '' || name === 'index.html') e.respondWith(open(request));
  } else if (name.startsWith(assets)) e.respondWith(hashed(request));
  else if (named.some((n) => name === n || (n.endsWith('/') && name.startsWith(n)))) e.respondWith(plain(request, url));
});
