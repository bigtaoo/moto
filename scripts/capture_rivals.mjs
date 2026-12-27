// The rivals' looks (§3.3.108), one close-up of each with the HUD and the name tags hidden: the proof that
// they tell apart without their tags. Plays the built game headless the way capture_cover.mjs does (a fake
// requestAnimationFrame and clock, frames pushed by hand over CDP), waits for each rival to be up on its
// scooter, and puts the camera beside it for each angle in ANGLES.
//
//   node scripts/capture_rivals.mjs dist --out shots/rivals --w 640 --h 480
//
// One PNG per (rival, angle): r<1..7>_<angle>.png, rival numbers in C.ROSTER order.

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
const OUT = resolve(flag('out', 'shots/rivals'));
const W = Number(flag('w', 640));
const H = Number(flag('h', 480));
const SAVE = flag('save', '{"races":20}');

// back: metres behind the rider (negative: in front), side: to its right, up: above the road, aim: the
// look-at's height, fov: degrees. The player mostly sees a rival from behind, so the back three-quarter
// comes first; the front one shows the helmets and the faces.
const ANGLES = [
  { name: 'back', back: 3.0, side: -1.7, up: 1.7, aim: 1.0, fov: 42 },
  { name: 'front', back: -3.2, side: 1.8, up: 1.4, aim: 1.0, fov: 42 },
];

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
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};

const SHIM = `(() => {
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
  try { localStorage.setItem('dummy-brawl-v1', ${JSON.stringify(SAVE)}); } catch (e) {}
  const ours = (u) => String(u || '').includes('dx.gamestao.com');
  const fetch0 = window.fetch.bind(window);
  window.fetch = (u, o) => (ours(typeof u === 'string' ? u : u && u.url) ? Promise.resolve(new Response(null, { status: 204 })) : fetch0(u, o));
  navigator.sendBeacon = () => true;
})();`;

// The camera move, run in the page: beside rider i's scooter, then one frame drawn.
const RIG = String.raw`window.__rig = {
  up(i) { const r = window.__game.world.riders[i]; return r && r.state === 'ride' && !r.finished; },
  shoot(i, a) {
    const v = window.__game.view, st = v.stage, cam = st.camera, root = v.riders[i].root;
    // the others out of the picture, so nobody stands between the camera and this one
    const hid = [];
    v.riders.forEach((rv, j) => { if (j !== i && rv.root.visible) { rv.root.visible = false; hid.push(rv.root); } });
    v.ragdolls.forEach((rd) => { if (rd.group.visible) { rd.group.visible = false; hid.push(rd.group); } });
    root.updateMatrixWorld(true);
    const p = root.matrixWorld.elements;
    // the rider's own heading (its +z), flattened
    let fx = p[8], fz = p[10];
    const fl = Math.hypot(fx, fz) || 1;
    fx /= fl; fz /= fl;
    const rx = -fz, rz = fx;
    const tx = p[12], ty = p[13] + a.aim, tz = p[14];
    cam.position.set(tx - fx * a.back + rx * a.side, p[13] + a.up, tz - fz * a.back + rz * a.side);
    cam.up.set(0, 1, 0);
    cam.lookAt(tx, ty, tz);
    cam.fov = a.fov;
    cam.updateProjectionMatrix();
    st.render();
    for (const o of hid) o.visible = true;
    return true;
  },
};
const s = document.createElement('style');
s.textContent = '#app > :not(canvas), body > :not(#app) {visibility:hidden !important}';
document.head.appendChild(s);`;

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
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;

const profile = mkdtempSync(join(tmpdir(), 'rivals-'));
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
    '--autoplay-policy=no-user-gesture-required',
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

await cdp('Page.enable');
await cdp('Runtime.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: SHIM });
await cdp('Page.navigate', { url: `http://127.0.0.1:${PORT}/?bot&lang=en` });

const BEAT = 1000 / 60;
const beats = (n) => evaluate(`__clock.beats(${n}, ${BEAT})`);

process.stdout.write('booting');
let ready = false;
for (let i = 0; i < 600 && !ready; i++) {
  await new Promise((r) => setTimeout(r, 50));
  try {
    await beats(2);
    ready = await evaluate(`!!(window.__game && __game.world && __game.state === 'race')`);
  } catch {
    /* still navigating */
  }
  if (i % 20 === 0) process.stdout.write('.');
}
if (!ready) throw new Error('the game never reached a race');
await evaluate(RIG);
process.stdout.write(` ${await evaluate('__game.world.div && __game.world.div.name || ""')}
`);
await beats(60 * 4); // past the countdown and the start, so they are spread out and riding

for (let i = 1; i <= 7; i++) {
  let waited = 0;
  while (!(await evaluate(`__rig.up(${i})`)) && waited < 60 * 30) {
    await beats(6);
    waited += 6;
  }
  for (const a of ANGLES) {
    await evaluate(`__rig.shoot(${i}, ${JSON.stringify(a)})`);
    const { data } = await cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
    writeFileSync(join(OUT, `r${i}_${a.name}.png`), Buffer.from(data, 'base64'));
  }
}
console.log(`7 rivals x ${ANGLES.length} angles at ${W}x${H} -> ${OUT}`);

ws.close();
server.close();
chrome.kill();
await new Promise((r) => chrome.on('exit', r));
try {
  await rm(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); // not `rmSync`: see Browser.quit
} catch (e) {
  console.warn(`the Chrome profile is still there (${e.code ?? e.message}): ${profile}`);
}
