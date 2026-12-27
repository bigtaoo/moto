// A cover frame staged by hand. capture_cover.mjs waited for the race to throw up a good moment and
// shot whatever it got; a cover has to say four things at once -- a dummy, a ridiculous ride under it,
// a rival going over the handlebars, a road with traffic on it -- and that hand is dealt perhaps once
// in a hundred races, from the wrong angle. So this builds the moment instead.
//
//   node scripts/stage_cover.mjs dist-cg --out shots --w 1920 --h 1080
//
// Nothing is faked: the game's own riders, scooters, ragdoll physics, comic pow and traffic are placed
// in the live scene and drawn by the game's own renderer. What the script does is stop the clock, move
// the pieces to their marks, let only the ragdoll fly on, and put the camera where a photographer would.
//
// How the clock stops: the shim below hijacks requestAnimationFrame, so the game's loop only advances
// when we beat it. Once the race is under way we stop beating -- the World never steps again, so the
// riders stay exactly where they are put -- and drive `view.update()` ourselves, which re-places every
// model from the frozen sim and carries the ragdoll, the scooter's tumble and the pow forward on their
// own. Then the camera is set from sim coordinates through `__game.worldAt` (the road is bent and hilly
// in the view, so a camera placed in world space by hand would sit in the scenery) and one frame drawn.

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
const SKIP = Number(flag('skip', 14));
const SAVE = flag('save', '{"races":6,"div":0,"garage":{"cur":1,"owned":[0,1]}}');
const TAG = flag('tag', 's');
const ONLY = flag('only', '');

// ---------------------------------------------------------------- the moment
//
// Sim coordinates: +z is down the road, +x is to the right of the screen, y is up. The player sits at
// z = 0 of this frame and everything else is given relative to them. Lanes are at -5.25, -1.75, 1.75, 5.25.

const SCENE = {
  speed: 26,
  /** The player: which lane, swinging which arm (1: towards the right of the screen), holding what. */
  px: -1.6,
  swing: 1,
  weapon: 'bat',
  /** The rival going over: where the body was hit, where its scooter slides on, and how hard it is thrown. */
  ko: { dx: 2.6, dz: 0.6, bx: 3.6, bz: 2.6, vx: 7, sp: 0.3, power: 1.15 },
  /** How many 1/60 s of the swing have run before the body leaves the ground: where the bat is. */
  lead: 6,
  /** The comic star where the blow landed; `big` is the orange knock-out one, which at this range
   *  eclipses both the bat and the rival -- the small yellow one is the one that reads. */
  pow: { x: 1.0, y: 1.5, z: 0.5, big: false },
  /** Riders still racing, for a pack behind the fight. */
  extras: [
    { i: 2, dx: 3.0, dz: 9 },
    { i: 3, dx: -2.4, dz: 16 },
  ],
  /** Traffic ahead: x across the road, z down it. */
  cars: [
    { id: 3, x: 5.25, z: 15, color: 0xd8d8d8, speed: 14 },
    { id: 7, x: -5.25, z: 27, color: 0x3f6fb5, speed: 13 },
    { id: 11, x: 1.75, z: 42, color: 0xb53f3f, speed: 15 },
  ],
  seed: 7,
};

/** Where the camera stands and what it looks at, both in the sim frame above; fov in degrees. */
const CAM = { x: -3.3, y: 1.4, z: -3.8, tx: 0.4, ty: 1.9, tz: 2.6, fov: 46 };

/**
 * The shots to take. `fly` is how many 1/60 s the ragdoll has been in the air when the shutter opens --
 * the one dial that changes the picture most, because it decides how high and how far gone the body is.
 * Eight is the frame: the rival is clear of its scooter, still low enough to read as a body and not a
 * speck, and the bat has not yet swung behind the player's own torso.
 *
 * Run it twice, once per shape:
 *   node scripts/stage_cover.mjs dist-cg --out store/shots --tag cover --only land
 *   node scripts/stage_cover.mjs dist-cg --out store/shots --tag cover --only port --w 1080 --h 1920
 *
 * The camera's fov is vertical, so a portrait frame of the same fov sees far less across the road than
 * a landscape one: the portrait shot opens it up and stands further back to keep both fighters in.
 */
const SHOTS = [
  { name: 'land', fly: 8 },
  { name: 'port', fly: 8, cam: { x: -3.6, y: 1.5, z: -5.2, tx: 0.6, ty: 2.0, tz: 2.6, fov: 68 } },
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

const SHOT = String.raw`window.__shot = {
  /** The z the whole composition is measured from: wherever the player happened to be when we froze it. */
  z0: 0,
  /** Our own dice, so the same scene is thrown the same way twice. */
  rnd(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); },

  /** Put the pieces on their marks. Nothing moves after this but the ragdoll, the fallen scooter and the star. */
  setup(c) {
    const g = window.__game, w = g.world, v = g.view;
    const rnd = this.rnd(c.seed);
    const p = w.player;
    const Z = this.z0 = p.z;
    w.patrol.active = false;
    w.pickups.length = 0;
    w.slicks.length = 0;

    p.x = p.px = c.px;
    p.pz = Z;
    p.state = 'ride';
    p.speed = c.speed;
    p.invT = 0; p.airT = 0; p.atkT = 0; p.charge = 0; p.hitT = 0; p.rubT = 0;
    p.weapon = c.weapon || null;
    v.riders[0].setDown(false);
    v.ragdolls[0].hide();

    // everyone else off the road first, so only the riders this shot wants are in it
    for (let i = 1; i < w.riders.length; i++) {
      const r = w.riders[i];
      r.state = 'away'; r.invT = 0;
      v.riders[i].setDown(false);
      v.ragdolls[i].hide();
    }

    // the rival going over the handlebars: down in the sim, its scooter sliding on without it, its
    // body handed to the same ragdoll throw a real knock-out uses
    const K = c.ko;
    const r = w.riders[1];
    r.state = 'down'; r.downT = 900; r.runT = 0; r.invT = 0; r.slide = 0;
    r.x = r.px = c.px + K.dx;
    r.z = r.pz = Z + K.dz;
    r.bikeX = r.bikePX = c.px + K.bx;
    r.bikeZ = r.bikePZ = Z + K.bz;
    r.speed = c.speed;
    r.weapon = null;
    v.riders[1].setDown(true, K.vx < 0 ? -1 : 1);
    v.ragdolls[1].throw(r.x, r.z, c.speed * K.sp, K.vx, rnd, K.power);

    for (const e of c.extras || []) {
      const x = w.riders[e.i];
      x.state = 'ride'; x.invT = 0;
      x.x = x.px = c.px + e.dx;
      x.z = x.pz = Z + e.dz;
      x.speed = c.speed;
    }

    w.cars.length = 0;
    for (const q of c.cars || []) w.cars.push({ id: q.id, x: q.x, z: Z + q.z, pz: Z + q.z, speed: q.speed, cruise: q.speed, lane: 0, color: q.color, brushed: false });

    // the blow itself: the player's arm coming round, sparks and the comic star where it landed
    // The swing runs on its own clock: c.lead ticks only the player's limbs, so the bat can already be
    // whipping through when the body leaves the ground a few frames later.
    v.riders[0].swing(c.swing, 4 / 30);
    for (let i = 0; i < (c.lead || 0); i++) v.riders[0].update(1 / 60, c.speed, 0);
    v.fx.pow(c.px + c.pow.x, c.pow.y, Z + c.pow.z, !!c.pow.big);
    v.fx.sparks(c.px + c.pow.x, c.pow.y, Z + c.pow.z, c.swing, true, rnd);
    return { z: Z, riders: w.riders.length, div: w.div.name };
  },

  /** Carry the frozen scene on by n sixtieths: only the ragdoll, the tumbling scooter and the star move. */
  run(n) {
    const v = window.__game.view;
    for (let i = 0; i < n; i++) v.update(1 / 60, 1);
    const b = v.ragdolls[1].body && v.ragdolls[1].body.pelvis;
    return b ? { x: +b.x.toFixed(2), y: +b.y.toFixed(2), z: +(b.z - this.z0).toFixed(2) } : null;
  },

  /** Stand the camera at a spot given in sim coordinates and draw one frame. */
  shoot(c) {
    const g = window.__game, v = g.view, st = v.stage, cam = st.camera;
    const Z = this.z0;
    const P = g.worldAt(c.x, c.y, Z + c.z);
    const T = g.worldAt(c.tx, c.ty, Z + c.tz);
    cam.position.set(P.x, P.y, P.z);
    cam.up.set(0, 1, 0);
    cam.lookAt(T.x, T.y, T.z);
    cam.fov = c.fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    // the comic star is a flat billboard turned to face whichever camera last drew it: turn it to this one
    v.fx.update(0, cam);
    st.render();
    return { cx: P.x, cy: P.y, cz: P.z };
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

const profile = mkdtempSync(join(tmpdir(), 'stage-'));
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
const evaluate = async (expression) => {
  const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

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
await evaluate(SHOT);
if (!(await evaluate('typeof __game.worldAt === "function"'))) {
  throw new Error(`${DIR} has no __game.worldAt -- rebuild it from a source tree that has it`);
}

// ride out onto open road, so the shot is not taken among the cones at the start
for (let s = 0; s < SKIP; s++) await beats(60);
console.log(
  ` ${await evaluate('__game.world.div.name')}, player at z ${Math.round(await evaluate('__game.world.player.z'))}`,
);

// From here the clock never beats again: the World is frozen and only view.update() runs.
let made = 0;
for (const shot of SHOTS) {
  if (ONLY && !ONLY.split(',').includes(shot.name)) continue;
  const scene = { ...SCENE, ...(shot.scene || {}) };
  const cam = { ...CAM, ...(shot.cam || {}) };
  await evaluate(`__shot.setup(${JSON.stringify(scene)})`);
  const at = await evaluate(`__shot.run(${shot.fly})`);
  if (at)
    process.stdout.write(`${shot.name}: body x ${at.x} y ${at.y} z ${at.z}
`);
  await evaluate(`__shot.shoot(${JSON.stringify(cam)})`);
  const { data } = await cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${TAG}_${shot.name}.png`), Buffer.from(data, 'base64'));
  made++;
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
