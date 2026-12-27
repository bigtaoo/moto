// Store screenshots for R5 (§3.3.130): real bot races with the HUD, candidates every 2.5 s, one sheet per spec.
//   node scripts/store_shots.mjs dist --out <dir> [--only L1,P2]   then copy the picks into store/screenshots/
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
const argv = process.argv.slice(2);
const flag = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? def : argv[i + 1];
};
const DIR = resolve(argv[0] ?? 'dist');
const OUT = resolve(flag('out', 'shots5'));
const ONLY = flag('only', '');
const SPECS = [
  { id: 'L1', z: 0, r: 0, w: 1920, h: 1080 },
  { id: 'L2', z: 1, r: 2, w: 1920, h: 1080 },
  { id: 'L3', z: 2, r: 1, w: 1920, h: 1080 },
  { id: 'L4', z: 3, r: 3, w: 1920, h: 1080 },
  { id: 'L5', z: 4, r: 0, w: 1920, h: 1080 },
  { id: 'P1', z: 0, r: 0, w: 1080, h: 1920 },
  { id: 'P2', z: 1, r: 3, w: 1080, h: 1920 },
  { id: 'P3', z: 3, r: 0, w: 1080, h: 1920 },
  { id: 'P4', z: 4, r: 1, w: 1080, h: 1920 },
].filter((s) => !ONLY || ONLY.split(',').includes(s.id));
let W = 1920,
  H = 1080;
const ZONE_NAMES = ['meadow', 'desert', 'autumn', 'snow', 'coast'];
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
mkdirSync(OUT, { recursive: true });
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};
const shim = (save) => `(() => {
  let t = 0;
  let q = [];
  window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  window.cancelAnimationFrame = () => {};
  Object.defineProperty(performance, 'now', { value: () => t, configurable: true });
  window.__clock = {
    get t() { return t; },
    beat(ms) { t += ms; const due = q; q = []; for (const cb of due) cb(t); },
    beats(n, ms) { for (let i = 0; i < n; i++) this.beat(ms); },
  };
  // the Bridge mock keeps the last race's save in its own keys, and it would win a tie on \`played\`: wipe it first
  if (location.protocol === 'http:') try { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('dummy-brawl-v1', ${JSON.stringify(save)}); } catch (e) {}
  const ours = (u) => String(u || '').includes('dx.gamestao.com');
  const fetch0 = window.fetch.bind(window);
  window.fetch = (u, o) => (ours(typeof u === 'string' ? u : u && u.url) ? Promise.resolve(new Response(null, { status: 204 })) : fetch0(u, o));
  navigator.sendBeacon = () => true;
  const s = document.createElement('style');
  s.textContent = '';
  // there is no document element yet when this runs on a new document
  addEventListener('DOMContentLoaded', () => document.head.appendChild(s));
})();`;

const server = createServer((req, res) => {
  const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const path = join(DIR, rel);
  if (!path.startsWith(DIR) || !existsSync(path)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
  createReadStream(path).pipe(res);
});
// a port of its own (5190-5199 are free for side sessions; 5180-5184 belong to the main checkout's servers)
await new Promise((r) => server.listen(Number(flag('port', '5194')), '127.0.0.1', r));
const PORT = server.address().port;

const profile = mkdtempSync(join(tmpdir(), 'daytime-'));
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--mute-audio',
    '--hide-scrollbars',
    '--window-size=1920,1920',
    '--force-device-scale-factor=1',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--enable-unsafe-swiftshader',
    '--use-angle=d3d11',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const portFile = join(profile, 'DevToolsActivePort');
let DEBUG_PORT = 0;
for (let i = 0; i < 400 && !DEBUG_PORT; i++) {
  if (chrome.exitCode !== null) throw new Error(`Chrome exited (${chrome.exitCode}) without opening a debugging port`);
  try {
    DEBUG_PORT = Number(readFileSync(portFile, 'utf8').split('\n')[0]) || 0;
  } catch {
    /* not written yet */
  }
  if (!DEBUG_PORT) await new Promise((r) => setTimeout(r, 50));
}
if (!DEBUG_PORT) throw new Error('Chrome never wrote DevToolsActivePort');

const json = async (path) => {
  for (let i = 0; i < 100; i++) {
    try {
      return await (await fetch(`http://127.0.0.1:${DEBUG_PORT}${path}`)).json();
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error('Chrome never answered on the debugging port');
};
const page = (await json('/json/list')).find((t) => t.type === 'page');
if (!page) throw new Error('Chrome opened no page to drive');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => {
  ws.onopen = r;
  ws.onerror = j;
});

let nextId = 0;
const waiting = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  const w = waiting.get(m.id);
  if (!w) return;
  waiting.delete(m.id);
  m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result);
};
const cdp = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    waiting.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) =>
  (await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
const shot = async () =>
  Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64');

await cdp('Page.enable');
await cdp('Runtime.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });

const BEAT = 1000 / 60;
const beats = (n) => evaluate(`__clock.beats(${n}, ${BEAT})`);
/** Seconds of race time since GO (the countdown is the world's own). */
const raceT = () => evaluate('(() => { const w = __game.world; return w.countdown > 0 ? -1 : w.tick / 60; })()');
const calls = () => evaluate('__game.view.stage.renderer.info.render.calls');
/** The time of day the stage is lit for ('-' on a build without them). */
const daytime = () => evaluate('(() => { const s = __game.view.stage; return (s.lit && s.lit.time) || "-"; })()');

for (const s of SPECS) {
  W = s.w;
  H = s.h;
  await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  const save = JSON.stringify({
    races: 40,
    played: 40,
    div: s.z,
    reach: s.z,
    cup: { of: 4, race: s.r, pts: [] },
    garage: { cur: 3, owned: [0, 3] },
  });
  const { identifier } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: shim(save) });
  await cdp('Page.navigate', { url: `http://127.0.0.1:${PORT}/?bot&lang=en&quality=5` });
  let ready = false;
  for (let i = 0; i < 600 && !ready; i++) {
    await new Promise((ok) => setTimeout(ok, 50));
    try {
      await beats(2);
      ready = await evaluate(`!!(window.__game && __game.world && __game.state === 'race')`);
    } catch {}
  }
  await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  if (!ready) throw new Error(`${s.id}: never reached a race`);
  const pngs = [];
  let next = 5;
  for (let i = 0; i < 60 * 300 && next <= 60; i++) {
    await beats(1);
    const t = await raceT();
    if (t >= next) {
      const b = await shot();
      const n = `${s.id}_${ZONE_NAMES[s.z]}_r${s.r}_t${next}`;
      writeFileSync(join(OUT, `${n}.png`), b);
      pngs.push({ b, n });
      next += 2.5;
    }
  }
  const time = await daytime();
  console.log(`${s.id} ${ZONE_NAMES[s.z]} r${s.r} ${time}: ${pngs.length} frames`);
  const TW = s.w > s.h ? 480 : 270,
    TH = Math.round((TW * H) / W),
    cols = s.w > s.h ? 4 : 7;
  const html =
    `<style>body{margin:0;background:#222;color:#eee;font:14px sans-serif;display:grid;grid-template-columns:repeat(${cols},${TW}px);gap:4px}figure{margin:0}img{width:${TW}px;height:${TH}px;display:block}figcaption{padding:1px 4px}</style>` +
    pngs
      .map(
        (p) =>
          `<figure><img src="data:image/png;base64,${p.b.toString('base64')}"><figcaption>${p.n}</figcaption></figure>`,
      )
      .join('');
  await cdp('Page.navigate', { url: 'about:blank' });
  await new Promise((ok) => setTimeout(ok, 200));
  const rows = Math.ceil(pngs.length / cols);
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: cols * (TW + 4),
    height: rows * (TH + 22),
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate(
    `document.documentElement.innerHTML = ${JSON.stringify(html)}; Promise.all([...document.images].map((i) => i.decode()))`,
  );
  writeFileSync(join(OUT, `sheet_${s.id}.png`), await shot());
}
ws.close();
server.close();
chrome.kill();
await new Promise((r) => chrome.on('exit', r));
try {
  await rm(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); // not `rmSync`: see Browser.quit
} catch (e) {
  console.warn(`the Chrome profile is still there (${e.code ?? e.message}): ${profile}`);
}
