// The web build's service worker in a real browser (P06): dist made into the web build twice, as if two
// deploys, and served from here.
//
//   node scripts/webapp/check.mjs dist          (npm run check:web, after a build)
//   node scripts/webapp/check.mjs dist --shots shots
//
// It goes: the first visit and whether Chrome would install it; no network at all (the server gone, not only
// Chrome's offline switch, which does not reach a worker); a second deploy, with a page of the first still
// open; the worker switched off; and what the two portals' pack scripts say to it.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Browser, sleep } from '../smoke/browser.mjs';
import { Checks } from '../smoke/checks.mjs';
import { VETERAN } from '../smoke/shim.mjs';

const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const DIST = resolve(argv[0] && !argv[0].startsWith('--') ? argv[0] : 'dist');
const SHOTS = argv.includes('--shots') ? resolve(argv[argv.indexOf('--shots') + 1]) : '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const TEMP = mkdtempSync(join(tmpdir(), 'webapp-'));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.webmanifest': 'application/manifest+json',
};
const HASH = /-([\w-]{8})\.js$/;

/** dist as a later build would leave it: every script changed, so every script under a new name. */
function later(from, to) {
  cpSync(from, to, { recursive: true });
  const dir = join(to, 'assets');
  const js = readdirSync(dir).filter((f) => HASH.test(f));
  const renamed = js.map((f) => {
    const old = HASH.exec(f)[1];
    return [f, f.replace(old, createHash('sha256').update(f).digest('hex').slice(0, 8))];
  });
  const texts = [join(to, 'index.html'), ...js.map((f) => join(dir, f))];
  for (const path of texts) {
    let s = readFileSync(path, 'utf8');
    for (const [a, b] of renamed) s = s.replaceAll(a, b);
    writeFileSync(path, path.endsWith('.js') ? `${s}\n/* later */` : s);
  }
  for (const [a, b] of renamed) renameSync(join(dir, a), join(dir, b));
}

/** Another domain (the collector, the relay). */
let abroad = 0;
const other = createServer((_, res) => {
  abroad++;
  res.writeHead(200, { 'access-control-allow-origin': '*' }).end('{}');
});
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));

const make = (from, to, ...more) =>
  execFileSync(process.execPath, [join(SCRIPTS, 'webApp.mjs'), from, to, ...more], { encoding: 'utf8' }).trim();
const python = process.platform === 'win32' ? 'python' : 'python3';
/** What a pack script says to `dir`: '' if it packs it, else the reason it stopped. */
function pack(script, dir, out) {
  try {
    execFileSync(python, ['-B', join(SCRIPTS, script), dir, out], { encoding: 'utf8', stdio: 'pipe' });
    return '';
  } catch (e) {
    return String(e.stderr || e.message);
  }
}

const READY = `!document.querySelector('#title').classList.contains('hidden') && !!document.querySelector('#title button:not([disabled])')`;
const RIDES = `document.querySelector('#title').classList.contains('hidden') && !!document.querySelector('#title button:not([disabled])')`;
const KEEPS = `(async () => { const out = {}; for (const n of await caches.keys()) out[n] = (await (await caches.open(n)).keys()).map((r) => r.url); return out; })()`;
const REG = `navigator.serviceWorker.getRegistration()`;
const STATE = `(async () => { const r = await ${REG}; return r ? [r.installing, r.waiting, r.active].map((w) => (w ? 1 : 0)).join('') : 'none'; })()`;
/** The build a page runs: its scripts, from the page and fetched since. */
const RUNS = `[...new Set([...document.querySelectorAll('script[src],link[rel=modulepreload]')].map((e) => e.src || e.href)
  .concat(performance.getEntriesByType('resource').map((e) => e.name)))].filter((u) => u.startsWith(location.origin) && u.endsWith('.js') && !u.endsWith('/sw.js')).map((u) => u.split('/').pop())`;
const races = (key) => `JSON.parse(localStorage.getItem('${key}') || '{}').races ?? 0`;

const began = Date.now();
const scripts = (dir) => new Set(readdirSync(join(dir, 'assets')).filter((f) => f.endsWith('.js')));
const part = (name) => console.log(`\n-- ${name} (${Math.round((Date.now() - began) / 1000)} s)`);
const passed = [];
const failed = [];
const errors = [];

/** One line of the check: our own domain on a port of its own (`site.dir` is what is deployed there), and a browser
 *  of its own that has never been to it. Two run side by side. */
async function story(name, dir, run) {
  const site = { dir, down: false, slow: 0, broken: false, asked: [] };
  const server = createServer(async (req, res) => {
    const name = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
    site.asked.push(`${req.method} ${name}`);
    if (site.down) return req.socket.destroy();
    if (name === 'index.html') {
      if (site.slow) await sleep(site.slow);
      if (site.broken) return res.writeHead(503, { 'content-type': 'text/html' }).end('broken');
    }
    if (name.startsWith('api/')) return res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
    const path = join(site.dir, name);
    if (!existsSync(path)) return res.writeHead(404).end();
    // as Cloudflare answers for static files: kept by the browser, asked about each time
    res.writeHead(200, {
      'content-type': TYPES[extname(path)] ?? 'application/octet-stream',
      'cache-control': 'public, max-age=0, must-revalidate',
    });
    res.end(readFileSync(path));
  });
  const b = new Browser(TEMP, 1280, 720);
  const shots = SHOTS && join(SHOTS, name);
  if (shots) mkdirSync(shots, { recursive: true });
  const c = new Checks(b, shots);
  const visit = async (path = '/') => {
    await b.cdp('Page.navigate', { url: `${b.origin}${path}` });
    await sleep(100);
  };
  const leave = () => b.cdp('Page.navigate', { url: 'about:blank' });
  /** Wait, in real time, for `expr` (a promise is fine). */
  async function when(expr, ms = 30_000) {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
      try {
        if (await b.evaluate(expr)) return true;
      } catch {
        /* between documents */
      }
    }
    return false;
  }
  const title = (name) => c.reach(name, READY, { n: 2, tries: 400, real: 20 });
  const allFrom = async (name, set) => {
    const got = await b.evaluate(RUNS);
    const odd = got.filter((f) => !set.has(f));
    c.mark(
      name,
      got.length > 3 && !odd.length,
      `${got.length} scripts${odd.length ? `, not ours: ${odd.join(' ')}` : ''}`,
    );
  };
  try {
    const port = await listen(server);
    await b.start();
    b.origin = `http://127.0.0.1:${port}`;
    await run({ b, c, site, title, visit, leave, when, allFrom });
  } catch (e) {
    c.mark(`${name}: the check itself`, false, e instanceof Error ? e.stack : String(e));
  }
  // the runs with no server fail loads on purpose; an uncaught throw is never on purpose
  b.forgive(0, (e) => /^log: Failed to load resource/.test(e));
  passed.push(...c.passed);
  failed.push(...c.failed);
  errors.push(...b.errors);
  await b.quit();
  server.close();
  server.closeAllConnections();
}

async function first({ b, c, site, title, when }, one) {
  part('the first visit');
  await b.open('', null);
  await c.reach('a new player is in race 1', RIDES, { n: 2, tries: 400, real: 20 });
  await sleep(9000); // past the two looks after which the page would register it
  c.mark('no worker while a race is on', (await b.evaluate(STATE)) === 'none');
  await b.open('', VETERAN);
  await title('a returning player: the title');
  const { errors, data } = await b.cdp('Page.getAppManifest');
  c.mark('manifest without errors', !errors.length && JSON.parse(data).name === 'Dummy Brawl', JSON.stringify(errors));
  c.mark(
    'the worker is in and has the page',
    await when(`(async () => !!(await ${REG})?.active && !!navigator.serviceWorker.controller)()`),
  );
  const { installabilityErrors } = await b.cdp('Page.getInstallabilityErrors');
  c.mark('Chrome would install it', !installabilityErrors.length, JSON.stringify(installabilityErrors));

  // the server's API and another domain go past the worker, and it keeps nothing of them
  site.asked.length = 0;
  await b.evaluate(
    `Promise.all([fetch('/api/x'), fetch('/api/x', { method: 'POST', body: '1' }), fetch('http://127.0.0.1:${other.address().port}/collect')]).then(() => 1)`,
  );
  c.mark(
    'the API and other domains are asked, not kept',
    site.asked.length === 2 && abroad === 1,
    site.asked.join(', '),
  );
  const keeps = Object.values(await b.evaluate(KEEPS));
  const want = readdirSync(one, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) =>
      join(e.parentPath, e.name)
        .slice(one.length + 1)
        .replaceAll('\\', '/'),
    )
    .filter((n) => /^(assets|audio)\/.*(?<!\.txt)$|^playgama-bridge-config\.json$/.test(n))
    .map((n) => `${b.origin}/${n}`);
  c.mark(
    'the worker keeps the page and the build, nothing else',
    keeps.length === 1 && [...keeps[0]].sort().join() === [...want, `${b.origin}/`].sort().join(),
    `${keeps[0]?.length} addresses`,
  );
}

async function offline({ b, c, site, title, visit, leave, allFrom }, one) {
  part('no network');
  // the career as the Bridge keeps it on our domain; the game's own copy is two races behind it
  await b.evaluate(`localStorage.setItem('save', ${JSON.stringify(VETERAN.replace('"races":20', '"races":22'))}); 1`);
  await leave();
  site.down = true;
  await visit('/?from=home');
  await title('offline: the title');
  await allFrom('offline: this build', scripts(one));
  c.mark("offline: the Bridge's career is there", (await b.evaluate(races('dummy-brawl-v1'))) === 22);
  await c.fact('offline: and on the card', `!!document.querySelector('#titleinfo .morego')`);
  // three races ridden offline, put there before the page starts: a page that is up stores its own save late
  const source = `if (location.protocol === 'http:') { const s = JSON.parse(localStorage.getItem('dummy-brawl-v1'));
    s.races = 25; if (s.played != null) s.played = 25; localStorage.setItem('dummy-brawl-v1', JSON.stringify(s)); }`;
  await leave();
  const { identifier } = await b.cdp('Page.addScriptToEvaluateOnNewDocument', { source });
  await visit();
  await title('offline again: the title');
  await b.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  c.mark('offline again: races ridden offline stay', (await b.evaluate(races('dummy-brawl-v1'))) === 25);
  await visit();
  await title('and once more: the title');
  c.mark('and once more: they are still there', (await b.evaluate(races('dummy-brawl-v1'))) === 25);
  site.down = false;
  site.broken = true;
  await visit();
  await title('the server answers 503: the title all the same');
  site.broken = false;
  site.slow = 9000;
  const t = Date.now();
  await visit();
  await title('the server takes 9 s: the title');
  c.mark('and sooner than that', Date.now() - t < 8500, `${((Date.now() - t) / 1000).toFixed(1)} s`);
  site.slow = 0;
}

async function deploy({ b, c, site, title, visit, leave, when, allFrom }, one, two) {
  part('a second deploy');
  await title('the first build: the title');
  c.mark('its worker is in', await when(`${STATE}.then((s) => s === '001')`));
  const seen = new Set(await b.evaluate(RUNS));
  const unseen = [...scripts(one)].filter((f) => !seen.has(f));
  site.dir = two;
  site.asked.length = 0;
  // the page left open wants a screen it has not fetched yet
  await c.fact(
    'the old page still gets its chunk',
    `fetch('./assets/${unseen[0]}').then((r) => r.ok && import('./assets/${unseen[1]}')).then((m) => !!m)`,
  );
  c.mark('though the server has it no more', !existsSync(join(two, 'assets', unseen[0])) && !site.asked.length);
  await visit();
  await title('the next open: the title');
  await allFrom('the next open is the new build, whole', scripts(two));
  c.mark('the new worker is fetched and waits', await when(`${STATE}.then((s) => s === '011')`));
  site.down = true;
  await visit();
  await title('offline before it took over: the title');
  await allFrom('and one build, whole', scripts(two));
  site.down = false;
  await leave();
  await sleep(1500);
  await visit();
  c.mark('with the old page closed it takes over', await when(`${STATE}.then((s) => s === '001')`));
  const keeps = await b.evaluate(KEEPS);
  const old = Object.values(keeps)
    .flat()
    .filter((u) => scripts(one).has(u.split('/').pop()));
  c.mark(
    "and the old build's files are gone",
    Object.keys(keeps).length === 1 && !old.length,
    Object.keys(keeps).join(),
  );
}

async function off({ c, site, title, visit, when }, dir) {
  part('switched off');
  site.dir = dir;
  await visit();
  await title('switched off: the title');
  c.mark(
    'no worker and no copies left',
    await when(`(async () => (await ${STATE}) === 'none' && !(await caches.keys()).length)()`),
  );
  c.mark('and the page registers none', !/\.register\(/.test(readFileSync(join(dir, 'index.html'), 'utf8')));
}

const [d2, one, two, none] = ['dist-2', 'dist-web-1', 'dist-web-2', 'dist-web-off'].map((n) => join(TEMP, n));
later(DIST, d2);
console.log([make(DIST, one), make(d2, two), make(d2, none, '--off')].join('\n'));
await listen(other);

const packs = [];
for (const [name, out] of [
  ['pack_playgama.py', 'a.zip'],
  ['pack_crazygames.py', 'cg'],
]) {
  const good = pack(name, DIST, join(TEMP, out));
  packs.push([`${name} takes dist`, !good, good]);
  for (const d of [one, none])
    packs.push([
      `${name} refuses ${d.slice(TEMP.length + 1)}`,
      /service worker/.test(pack(name, d, join(TEMP, `no-${out}`))),
    ]);
}
await Promise.all([
  story('offline', one, async (s) => {
    for (const p of packs) s.c.mark(...p);
    await first(s, one);
    await offline(s, one);
  }),
  story('deploy', one, async (s) => {
    await s.b.open('', VETERAN);
    await deploy(s, one, two);
    await off(s, none);
  }),
]);

for (const e of errors) console.log(`ERROR ${e}`);
const took = Math.round((Date.now() - began) / 1000);
console.log(`\n${passed.length} checkpoints passed, ${failed.length} failed, ${errors.length} page errors, ${took} s`);
other.close();
other.closeAllConnections();
rmSync(TEMP, { recursive: true, force: true, maxRetries: 10 });
process.exit(failed.length || errors.length ? 1 : 0);
