// The headless smoke test (S03): the built game in headless Chrome, played through a race, its results,
// the garage and every door on the title card, on a fake clock the script steps itself. It fails if the
// page throws, logs an error, misses a screen it should reach, or draws an all-black canvas.
//
//   node scripts/smoke.mjs dist                 (npm run smoke, after a build)
//   node scripts/smoke.mjs dist --shots shots   (and a PNG at every checkpoint)
//
// The clock is capture_cover.mjs's: requestAnimationFrame only queues, and performance.now() is whatever
// the script last stepped it to, so a run plays the same on a slow CI box as on a fast one. Real time
// still passes between steps, which is what the lazy chunks (the garage, launch mode, the pickers) need
// to arrive. The Bridge and the collector are kept off the network: the game must stand without both.
// CHROME=/path/to/chrome picks the browser.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const flag = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? def : argv[i + 1];
};
const DIR = resolve(argv[0] ?? 'dist');
const SHOTS = flag('shots', '') ? resolve(flag('shots', '')) : '';
const W = 1280;
const H = 720;
// a veteran: every door on the card is open (the shift and the free race at 3 races, launch at 2), the
// garage has something to sell, and there is cash for the free race's stakes. The race the bot rides at
// boot is the cup's last, so the cup ends on it and the card offers the division picker after (it hides mid-cup).
const SAVE = '{"races":20,"div":2,"cash":5000,"garage":{"cur":3,"owned":[0,3]},"cup":{"race":3,"pts":[]}}';

const CHROME = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && existsSync(p));
if (!CHROME) throw new Error('no Chrome found (set CHROME=)');
if (!existsSync(join(DIR, 'index.html'))) throw new Error(`${DIR} has no index.html -- build first`);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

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
    // a frame that throws is reported as uncaught, as the browser would, and the rest of the frame still runs
    beat(ms) { t += ms; const due = q; q = []; for (const cb of due) { try { cb(t); } catch (e) { reportError(e); } } },
    beats(n, ms) { for (let i = 0; i < n; i++) this.beat(ms); },
  };
  try { localStorage.setItem('dummy-brawl-v1', ${JSON.stringify(SAVE)}); } catch (e) {}
  const ours = (u) => String(u || '').includes('dx.gamestao.com');
  const fetch0 = window.fetch.bind(window);
  window.fetch = (u, o) => (ours(typeof u === 'string' ? u : u && u.url) ? Promise.resolve(new Response(null, { status: 204 })) : fetch0(u, o));
  navigator.sendBeacon = () => true;
})();`;

// In the page: draw one frame, shrink the canvas onto a small 2D one, and say how much of it is lit.
// Read back in the same task as the draw, so the WebGL buffer has not been cleared yet.
const LIT = `(() => {
  const st = window.__game && __game.view && __game.view.stage;
  if (!st) return -1;
  st.render();
  const src = document.getElementById('c');
  const c = document.createElement('canvas');
  c.width = 64; c.height = 36;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0, c.width, c.height);
  const px = g.getImageData(0, 0, c.width, c.height).data;
  let lit = 0;
  for (let i = 0; i < px.length; i += 4) if (Math.max(px[i], px[i + 1], px[i + 2]) > 24) lit++;
  return lit / (c.width * c.height);
})()`;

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
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

const profile = mkdtempSync(join(tmpdir(), 'smoke-'));
const linux = process.platform === 'linux';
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
    process.platform === 'win32' ? '--use-angle=d3d11' : '--use-angle=swiftshader',
    ...(linux ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
    'about:blank',
  ],
  { stdio: 'ignore' },
);

/** Shut everything down; the run's verdict is the exit code. */
async function quit(code) {
  try {
    ws?.close();
  } catch {
    /* already gone */
  }
  server.close();
  chrome.kill();
  if (chrome.exitCode === null) await new Promise((r) => chrome.on('exit', r));
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  } catch {
    /* the OS will */
  }
  process.exit(code);
}

let ws = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Chrome's debugging port, once it has written it; null if it died or never did. */
async function debugPort() {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 400; i++) {
    if (chrome.exitCode !== null)
      throw new Error(`Chrome exited (${chrome.exitCode}) without opening a debugging port`);
    try {
      const p = Number(readFileSync(portFile, 'utf8').split('\n')[0]);
      if (p) return p;
    } catch {
      /* not written yet */
    }
    await sleep(50);
  }
  throw new Error('Chrome never wrote DevToolsActivePort');
}
// a setup that fails still takes Chrome and its profile down with it
try {
  const port = await debugPort();
  const json = async (path) => {
    for (let i = 0; i < 100; i++) {
      try {
        return await (await fetch(`http://127.0.0.1:${port}${path}`)).json();
      } catch {
        await sleep(100);
      }
    }
    throw new Error('Chrome never answered on the debugging port');
  };
  const target = (await json('/json/list')).find((t) => t.type === 'page');
  if (!target) throw new Error('Chrome opened no page to drive');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = () => j(new Error('the debugging socket would not open'));
  });
} catch (e) {
  console.log(`FAIL  setup: ${e instanceof Error ? e.message : e}`);
  await quit(1);
}

/** Everything that went wrong in the page: uncaught throws and rejections, console.error, and our own
 *  origin's failed loads (a missing chunk). The blocked Bridge and collector are not ours. */
const errors = [];
let nextId = 0;
const waiting = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    errors.push(`uncaught: ${d.exception?.description ?? d.text}`);
  } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errors.push(`console.error: ${m.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ')}`);
  } else if (
    m.method === 'Log.entryAdded' &&
    m.params.entry.level === 'error' &&
    String(m.params.entry.url ?? '').startsWith(ORIGIN)
  ) {
    errors.push(`log: ${m.params.entry.text} (${m.params.entry.url})`);
  }
  const w = waiting.get(m.id);
  if (!w) return;
  waiting.delete(m.id);
  m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result);
};
const cdp = (method, params = {}) =>
  new Promise((res, rej) => {
    const id = ++nextId;
    waiting.set(id, { resolve: res, reject: rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails)
    throw new Error(`in the page: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
  return r.result.value;
};

const BEAT = 1000 / 60;
const beats = (n) => evaluate(`__clock.beats(${n}, ${BEAT})`);

/** A failed evaluate that only means the page is between documents, not that something in it threw. */
const between = (e) => /context|navigat|target closed|session closed/i.test(e instanceof Error ? e.message : String(e));
/** Step the clock `n` frames at a time, with real time in between for chunks and promises, until `expr`
 *  holds in the page. False if it never did within `tries`. A throw out of the stepping (one the shim did
 *  not catch) is the page's error, and is counted as one. */
async function until(expr, { n = 4, tries = 200, real = 15 } = {}) {
  for (let i = 0; i < tries; i++) {
    try {
      if (await evaluate(expr)) return true;
    } catch {
      /* the page is between documents, or not there yet */
    }
    await sleep(real);
    try {
      await beats(n);
    } catch (e) {
      if (!between(e)) errors.push(`stepping: ${e instanceof Error ? e.message : e}`);
    }
  }
  return false;
}

const passed = [];
const failed = [];
let shot = 0;
/** One checkpoint: `expr` must come true in the page. */
async function reach(name, expr, opts) {
  const ok = await until(expr, opts);
  (ok ? passed : failed).push(name);
  console.log(`${ok ? '  ok ' : 'FAIL '} ${name}`);
  if (ok && SHOTS) {
    const { data } = await cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
    writeFileSync(
      join(SHOTS, `${String(++shot).padStart(2, '0')}_${name.replace(/[^a-z0-9]+/gi, '_')}.png`),
      Buffer.from(data, 'base64'),
    );
  }
  return ok;
}
/** Click the first `sel` in the page (inside `within`, if given); false if there is none. */
const click = (sel, within = 'document') =>
  evaluate(
    `(() => { const b = (${within}).querySelector(${JSON.stringify(sel)}); if (!b) return false; b.click(); return true; })()`,
  );
/** Click, and count a missing button as a failed checkpoint. */
async function press(name, sel, within) {
  if (await click(sel, within)) return true;
  failed.push(`${name} (no ${sel})`);
  console.log(`FAIL  ${name}: no ${sel} to press`);
  return false;
}
async function lit(name, floor = 0.05) {
  const f = await evaluate(LIT);
  const ok = f >= floor;
  (ok ? passed : failed).push(`${name} lit`);
  console.log(`${ok ? '  ok ' : 'FAIL '} ${name}: ${(f * 100).toFixed(0)}% of the canvas lit`);
}

const SHOWN = (id) =>
  `!!document.querySelector('${id}') && !document.querySelector('${id}').classList.contains('hidden')`;
const TITLE = `__game.state === 'title' && ${SHOWN('#title')} && !document.querySelector('.launch') && !document.querySelector('.overlay.subpage')`;
const RESULTS = `__game.state === 'results' && ${SHOWN('#results')}`;
const RACING = `__game.state === 'race' && !!__game.world && __game.world.countdown <= 0`;
const SUBPAGE = `!!document.querySelector('.overlay.subpage')`;
const PAGE = 'document.querySelector(".overlay.subpage")';
/** The results' buttons arm 600 ms after they show; a second of game time clears it. */
const armResults = () => beats(70);

/** A race from its countdown to its results, the bot riding it. */
async function raceToResults(kind) {
  if (!(await reach(`${kind}: racing`, RACING, { n: 30, tries: 100 }))) return false;
  await lit(`${kind} race`);
  if (!(await reach(`${kind}: results`, RESULTS, { n: 120, tries: 200, real: 2 }))) return false;
  await armResults();
  await firstScreen(`${kind} results`);
  return true;
}
/** S09: the results' main button is on the first screen, not under the fold of the card. */
const FIRST_SCREEN = `(() => { const b = document.querySelector('#results .again, #results .home'); if (!b) return false;
  const r = b.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; })()`;
async function firstScreen(name) {
  const ok = await evaluate(FIRST_SCREEN);
  (ok ? passed : failed).push(`${name} main button on screen`);
  console.log(`${ok ? '  ok ' : 'FAIL '} ${name}: main button on the first screen`);
}
/** From the results back to the title card. */
async function resultsHome(kind) {
  await armResults();
  if (!(await press(`${kind}: home`, '#results .home'))) return;
  await reach(`${kind}: back on the title`, TITLE);
}

/** A title tile that opens a page over the card, closed by its Back. */
async function subpage(name, tile) {
  if (!(await press(name, `#titleinfo ${tile}`))) return;
  if (!(await reach(`${name}: page`, SUBPAGE))) return;
  await press(`${name}: back`, '.back', PAGE);
  await reach(`${name}: closed`, TITLE);
}

let code = 0;
try {
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Log.enable');
  await cdp('Network.enable');
  await cdp('Network.setBlockedURLs', { urls: ['*bridge.playgama.com*', '*dx.gamestao.com*'] });
  await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: SHIM });
  await cdp('Page.navigate', { url: `${ORIGIN}/?bot&lang=en&len=500` });

  // the career race the bot starts at boot, its results, and the garage off them
  if (
    (await reach('boot', `!!(window.__game && __game.world && __game.state === 'race')`, {
      n: 2,
      tries: 600,
      real: 50,
    })) &&
    (await raceToResults('career'))
  ) {
    if (await press('results: garage', '#results .garagego')) {
      await reach('results: garage open', `${SHOWN('#garage')} && !!document.querySelector('#garage .gback')`);
      // S09: the show stand is up behind the card, and lit
      if (await reach('results: show stand', `!!document.querySelector('#garage.showcase')`)) await lit('show stand');
      await press('results: garage back', '#garage .gback');
      await reach('results: back from the garage', RESULTS);
    }
    await resultsHome('career');
  }

  // every door on the title card, and back
  await lit('title');
  if (await press('title: garage', '#titleinfo .garagego')) {
    await reach('title: garage open', `${SHOWN('#garage')} && !!document.querySelector('#garage .gback')`);
    await press('title: garage back', '#garage .gback');
    await reach('title: back from the garage', TITLE);
  }
  if (await press('title: launch', '#titleinfo .launchgo')) {
    if (await reach('launch mode', `!!document.querySelector('.launch .lx')`)) {
      await beats(120);
      await lit('launch mode');
      await press('launch: exit', '.launch .lx');
      await reach('launch: back on the title', TITLE);
    }
  }
  await subpage('free picker', '.freego');
  await subpage('division picker', '.stopgo');
  await subpage('daily page', '.dailygo');
  await subpage('achievements', '.achsgo');
  if (await press('settings', '#titleinfo .optsgo')) {
    await reach('settings open', SHOWN('#paused'));
    await press('settings: back', '#paused [data-a=resume]');
    await reach('settings closed', `${TITLE} && !(${SHOWN('#paused')})`);
  }

  // the three side races, each to its results and home
  if ((await press('shift', '#titleinfo .shiftgo')) && (await raceToResults('shift'))) await resultsHome('shift');
  if (
    (await press('free race', '#titleinfo .freego')) &&
    (await reach('free: picker', SUBPAGE)) &&
    (await press('free: track', '.pick', PAGE)) &&
    (await raceToResults('free'))
  )
    await resultsHome('free');
  if (
    (await press('daily', '#titleinfo .dailygo')) &&
    (await reach('daily: page', SUBPAGE)) &&
    (await press('daily: race', '.dracego', PAGE)) &&
    (await raceToResults('daily'))
  )
    await resultsHome('daily');

  // a career race off the card, and "next race" on its results: the save is under-geared with cash to
  // spend, so the garage stop stands in front of the next race, and its foot button goes racing
  if (
    (await press('career again', '#title button')) &&
    (await raceToResults('career 2')) &&
    (await press('results: next race', '#results .again')) &&
    (await reach(
      'stop: garage',
      `${SHOWN('#garage')} && !!document.querySelector('#garage .gfirst, #garage .primary.gback')`,
    )) &&
    (await press('stop: go', '#garage .gfirst, #garage .primary.gback'))
  ) {
    await reach('stop: racing', RACING, { n: 30, tries: 100 });
  }

  await sleep(200); // a late rejection still lands in the log
} catch (e) {
  failed.push(`the run itself: ${e instanceof Error ? e.message : e}`);
  console.log(`FAIL  ${failed.at(-1)}`);
}

for (const e of errors) console.log(`ERROR ${e}`);
console.log(`\n${passed.length} checkpoints passed, ${failed.length} failed, ${errors.length} page errors`);
if (failed.length || errors.length) code = 1;
await quit(code);
