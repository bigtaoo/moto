// Times of day (T09, §3.3.125), checked headless: for each zone and each race of a cup, play the built game
// with the bot, log the draw calls (`renderer.info.render.calls`) at a few moments, and take one frame in
// colour and one in grey (the night-readability check). Then lay each zone's frames out on one contact sheet.
//
//   node scripts/capture_daytime.mjs dist --out shots --tag after --zones 0,1,2,3,4 --races 0,1,2,3
//
// The fake clock and requestAnimationFrame are capture_cover.mjs's: the browser pane's frames don't run, and
// a hidden headless tab's would be throttled. The save's `div` picks the zone and `cup.race` the race of the
// cup (which picks the time of day); `races: 20` keeps the rookie easing and the tutorial out of it.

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
const OUT = resolve(flag('out', 'shots'));
const W = Number(flag('w', 1280));
const H = Number(flag('h', 720));
const TAG = flag('tag', 'd');
const ZONES = flag('zones', '0,1,2,3,4').split(',').map(Number);
const RACES = flag('races', '0,1,2,3').split(',').map(Number);
const QUALITY = flag('quality', '5');
/** Seconds into the race of the frame that is kept, and of the draw-call samples. */
const SHOT_AT = Number(flag('shot', 9));
const SAMPLES = [4, 6, 9, 12, 15];
const ZONE_NAMES = ['meadow', 'desert', 'autumn', 'snow', 'coast'];

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => existsSync(p));
if (!CHROME) throw new Error('no Chrome found');
if (!existsSync(join(DIR, 'index.html'))) throw new Error(`${DIR} has no index.html -- build first`);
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
  s.textContent = '#app > :not(canvas){visibility:hidden} body.grey canvas{filter:grayscale(1)}';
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
await new Promise((r) => server.listen(Number(flag('port', '5193')), '127.0.0.1', r));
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
    `--window-size=${W},${H}`,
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

const results = [];
const frames = {};
for (const z of ZONES) {
  frames[z] = [];
  for (const r of RACES) {
    const save = JSON.stringify({
      races: 20,
      played: 20,
      div: z,
      reach: z,
      cup: { of: 4, race: r, pts: [] },
      garage: { cur: 3, owned: [0, 3] },
    });
    const { identifier } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: shim(save) });
    await cdp('Page.navigate', { url: `http://127.0.0.1:${PORT}/?bot&lang=en&quality=${QUALITY}` });
    let ready = false;
    for (let i = 0; i < 600 && !ready; i++) {
      await new Promise((ok) => setTimeout(ok, 50));
      try {
        await beats(2);
        ready = await evaluate(`!!(window.__game && __game.world && __game.state === 'race')`);
      } catch {
        /* still navigating */
      }
    }
    await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    if (!ready) throw new Error(`zone ${z} race ${r}: the game never reached a race`);
    const got = [];
    let png = null;
    let grey = null;
    for (let i = 0, k = 0; i < 60 * 40 && k < SAMPLES.length; i++) {
      await beats(1);
      const t = await raceT();
      if (t >= SAMPLES[k]) {
        got.push(await calls());
        k++;
      }
      if (!png && t >= SHOT_AT) {
        png = await shot();
        await evaluate(`document.body.classList.add('grey')`);
        grey = await shot();
        await evaluate(`document.body.classList.remove('grey')`);
      }
    }
    const time = await daytime();
    const name = `${TAG}_${ZONE_NAMES[z]}_r${r}_${time}`;
    if (png) writeFileSync(join(OUT, `${name}.png`), png);
    if (grey) writeFileSync(join(OUT, `${name}_grey.png`), grey);
    frames[z].push({ r, time, png, grey });
    const avg = got.reduce((a, b) => a + b, 0) / (got.length || 1);
    results.push({ zone: ZONE_NAMES[z], race: r, time, calls: got, avg: Math.round(avg * 10) / 10 });
    console.log(
      `${ZONE_NAMES[z].padEnd(7)} race ${r}  ${String(time).padEnd(7)} calls ${got.join(' ')}  avg ${avg.toFixed(1)}`,
    );
  }
}
writeFileSync(join(OUT, `${TAG}_calls.json`), JSON.stringify(results, null, 2));

// one contact sheet per zone: the races across, colour above and grey below
const TW = 480;
const TH = Math.round((TW * H) / W);
for (const z of ZONES) {
  const fs = frames[z].filter((f) => f.png);
  if (!fs.length) continue;
  const cell = (b, label) =>
    `<figure><img src="data:image/png;base64,${b.toString('base64')}"><figcaption>${label}</figcaption></figure>`;
  const html = `<style>body{margin:0;background:#222;color:#eee;font:16px sans-serif;display:grid;grid-template-columns:repeat(${fs.length},${TW}px);gap:4px}
    figure{margin:0}img{width:${TW}px;height:${TH}px;display:block}figcaption{padding:2px 6px}</style>
    ${fs.map((f) => cell(f.png, `${ZONE_NAMES[z]} race ${f.r + 1}: ${f.time}`)).join('')}
    ${fs.map((f) => cell(f.grey, `grey: ${f.time}`)).join('')}`;
  await cdp('Page.navigate', { url: 'about:blank' });
  await new Promise((ok) => setTimeout(ok, 200));
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: fs.length * (TW + 4),
    height: 2 * (TH + 26) + 4,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate(
    `document.documentElement.innerHTML = ${JSON.stringify(html)}; Promise.all([...document.images].map((i) => i.decode()))`,
  );
  writeFileSync(join(OUT, `${TAG}_${ZONE_NAMES[z]}_sheet.png`), await shot());
  await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
}
console.log(`-> ${OUT}`);

ws.close();
server.close();
chrome.kill();
await new Promise((r) => chrome.on('exit', r));
try {
  await rm(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); // not `rmSync`: see Browser.quit
} catch (e) {
  console.warn(`the Chrome profile is still there (${e.code ?? e.message}): ${profile}`);
}
