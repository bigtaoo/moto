// Close-up frames for the store covers. The chase camera sits 6.6 m behind the player and 3.8 m up,
// which is why every frame we had was a mid-distance shot of somebody's back -- fine in motion, dead
// as a thumbnail. This script plays the built game headless like capture_trailer.mjs does, waits for
// a dummy to come off its scooter, then moves the camera onto that ragdoll and renders a single frame
// from two or three metres away before anything else can draw over it.
//
//   node scripts/capture_cover.mjs dist-cg --out shots --w 1920 --h 1080 --shots 24
//
// It writes one PNG per (moment, angle) pair so there is a contact sheet to pick from; the angles are
// the ANGLES table below. The HUD is hidden the same way the old frames hid it.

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
const DIR = resolve(argv[0] ?? 'dist-cg');
const OUT = resolve(flag('out', 'shots'));
const W = Number(flag('w', 1920));
const H = Number(flag('h', 1080));
const SKIP = Number(flag('skip', 12));
const SHOTS = Number(flag('shots', 24));
const SAVE = flag('save', '{"races":20,"div":3,"garage":{"cur":3,"owned":[0,3]}}');
const TAG = flag('tag', 'c');

// back: metres behind the body, side: metres to its right, up: metres above it, aim: where the look-at
// sits above the body's origin, fov: degrees. Low and close, so the sky carries the silhouette.
const ANGLES = [
  { name: 'a', back: 4.0, side: 1.8, up: -0.3, aim: 0.5, fov: 42 },
  { name: 'b', back: 3.4, side: -2.2, up: -0.5, aim: 0.55, fov: 40 },
  { name: 'c', back: 4.6, side: 0.4, up: -0.5, aim: 0.55, fov: 44 },
  { name: 'd', back: 5.4, side: -1.0, up: -1.1, aim: 0.6, fov: 46 },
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

// The camera move, run in the page. Everything is read off matrixWorld so no THREE constructor is
// needed in here: column 2 of the camera's matrix is its backward axis, column 0 its right.
const COVER = String.raw`window.__cover = {
  /** A ragdoll worth shooting: in the air or just down, near the player, newest fall first. */
  find() {
    const v = window.__game.view, w = window.__game.world;
    let best = -1, bestAge = 9;
    for (let i = 0; i < v.ragdolls.length; i++) {
      const rd = v.ragdolls[i];
      if (!rd.active || rd.age > 0.8 || rd.age < 0.15) continue;
      const r = w.riders[i], p = w.player;
      if (Math.abs(r.z - p.z) > 34) continue;
      if (rd.age < bestAge) { best = i; bestAge = rd.age; }
    }
    return best;
  },
  /**
   * Where the body is, in world space. The ragdoll's own group sits at the origin -- dollRig poses the
   * BONES, each one already converted to world space -- so the group's matrix tells us nothing. Bone 0
   * is the torso (at the pelvis), bone 1 the head.
   */
  at(i) {
    const rd = window.__game.view.ragdolls[i];
    // the rig is its own class since a973831; an older build has the bones straight on the ragdoll
    const bones = (rd.rig && rd.rig.bones) || rd.bones;
    if (!bones) return null;
    rd.group.updateMatrixWorld(true);
    const p = bones[0].matrixWorld.elements, h = bones[1].matrixWorld.elements;
    return { px: p[12], py: p[13], pz: p[14], hx: h[12], hy: h[13], hz: h[14] };
  },
  /** Point the camera at ragdoll i from a, and draw one frame. */
  shoot(i, a) {
    const b = this.at(i);
    if (!b) return null;
    // aim between the pelvis and the head, so both stay in a tight frame
    const tx = b.px + (b.hx - b.px) * a.aim, ty = b.py + (b.hy - b.py) * a.aim, tz = b.pz + (b.hz - b.pz) * a.aim;
    const v = window.__game.view, st = v.stage, cam = st.camera;
    cam.updateMatrixWorld(true);
    const e = cam.matrixWorld.elements;
    // the chase camera's forward, flattened onto the ground so a close shot is not tilted
    let fx = -e[8], fz = -e[10];
    const fl = Math.hypot(fx, fz) || 1;
    fx /= fl; fz /= fl;
    const rx = -fz, rz = fx;
    cam.position.set(tx - fx * a.back + rx * a.side, ty + a.up, tz - fz * a.back + rz * a.side);
    cam.up.set(0, 1, 0);
    cam.lookAt(tx, ty, tz);
    cam.fov = a.fov;
    cam.updateProjectionMatrix();
    st.render();
    return { tx: tx, ty: ty, tz: tz, cx: cam.position.x, cy: cam.position.y, cz: cam.position.z };
  },
};
const s = document.createElement('style');
s.textContent = '#app > :not(canvas){visibility:hidden}';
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

const profile = mkdtempSync(join(tmpdir(), 'cover-'));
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
await evaluate(COVER);
process.stdout.write(` ${await evaluate('__game.world.div && __game.world.div.name || ""')}\n`);

for (let s = 0; s < SKIP; s++) await beats(60);

let made = 0;
let waited = 0;
while (made < SHOTS && waited < 60 * 60 * 4) {
  const i = await evaluate('__cover.find()');
  if (i < 0) {
    await beats(4);
    waited += 4;
    continue;
  }
  for (const a of ANGLES) {
    if (made >= SHOTS) break;
    const where = await evaluate(`__cover.shoot(${i}, ${JSON.stringify(a)})`);
    if (!where) throw new Error('the ragdoll has no bones to aim at -- is dist-cg older than the class split?');
    if (made === 0)
      console.log(`
  body at ${where.tx.toFixed(1)}, ${where.ty.toFixed(1)}, ${where.tz.toFixed(1)}  camera at ${where.cx.toFixed(1)}, ${where.cy.toFixed(1)}, ${where.cz.toFixed(1)}`);
    const { data } = await cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const name = `${TAG}_${String(made).padStart(3, '0')}_${a.name}.png`;
    writeFileSync(join(OUT, name), Buffer.from(data, 'base64'));
    made++;
  }
  // let this fall finish and the race carry on, so the next moment is a different one
  await beats(110);
  waited += 110;
}
console.log(`${made} frames at ${W}x${H} -> ${OUT}`);

ws.close();
server.close();
chrome.kill();
await new Promise((r) => chrome.on('exit', r));
try {
  await rm(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); // not `rmSync`: see Browser.quit
} catch (e) {
  console.warn(`the Chrome profile is still there (${e.code ?? e.message}): ${profile}`);
}
