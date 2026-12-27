// The nine store screenshots (P02): real bot races with the HUD, and pages of the crash lab. The same build gives
// the same pictures again: the clock, the date and the dice are the script's own (scripts/smoke/shim.mjs and `fix`
// below), and the saves are made here or by the growth model (scripts/ui_audit/lives.ts).
//
//   npm run build
//   node scripts/store_shots.mjs dist                        makes all nine, into store/screenshots/
//   node scripts/store_shots.mjs dist --out <dir> --only L1  some of them, elsewhere
//   node scripts/store_shots.mjs dist --scout <dir>          to pick a moment: a frame every 2.5 s of each race, on
//                                                            one sheet per race (R5's way, §3.3.130), and every
//                                                            department for a lab page; with --near, every
//                                                            0.2 s round the second chosen
// What each picture shows is in store/README.md.

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from './smoke/browser.mjs';
import { BEAT, BOOTED, Checks, MORE } from './smoke/checks.mjs';
import { toTitle } from './smoke/veteran.mjs';
import { ShotBrowser } from './ui_audit/session.mjs';

const argv = process.argv.slice(2);
const flag = (name) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : '');
const DIST = resolve(argv[0] ?? 'dist');
const SCOUT = flag('scout');
const OUT = resolve(SCOUT || flag('out') || 'store/screenshots');
const ONLY = flag('only').split(',').filter(Boolean);

/**
 * A race: `cls` the licence class (0 D … 6 Legend) and `div` the division, which together are the road
 * (src/sim/roads.ts CLASS_ROADS; `road` is its name), `r` the race of the cup, which is the time of day
 * (src/view/daytime.ts), `ride` the vehicle (src/sim/ladder.ts VEHICLES), `carry` a weapon taken along, `at` the
 * second of the race it is taken.
 * From class C up the rivals are too strong for a rider with nothing, so the save there is a player's `hours` in.
 * A lab page: `dept` the department ('' the lobby), `hours` how far the player is.
 */
const SHOTS = [
  { id: 'L1', file: 'landscape_1_meadow', road: 'Rookie Meadow', cls: 0, div: 0, r: 0, ride: 0, at: 12.5 },
  { id: 'L2', file: 'landscape_2_funfair', road: 'Dizzy Funfair', cls: 4, hours: 52, div: 0, r: 0, ride: 10, at: 17.4 },
  { id: 'L3', file: 'landscape_3_harbour', road: 'Crane Harbour', cls: 3, hours: 32, div: 2, r: 2, ride: 8, at: 5 },
  { id: 'L4', file: 'landscape_4_lab', dept: '', hours: 52 },
  { id: 'L5', file: 'landscape_5_airport', road: 'Runway Nine', cls: 3, hours: 32, div: 0, r: 0, ride: 7, at: 5.2 },
  { id: 'P1', file: 'portrait_1_meadow', road: 'Rookie Meadow', cls: 0, div: 0, r: 0, ride: 0, at: 9.4 },
  { id: 'P2', file: 'portrait_2_carpark', road: 'Trolley Park', cls: 3, hours: 32, div: 1, r: 0, ride: 1, at: 19 },
  { id: 'P3', file: 'portrait_3_lab', dept: 'mods', hours: 60 },
  { id: 'P4', file: 'portrait_4_snow', road: 'Frost Pass', cls: 0, div: 3, r: 0, ride: 9, at: 27.7 },
];

/** A page is laid out as on a laptop or a phone and drawn finer, so its words are of a readable size. */
const SIZE = {
  L: { view: { w: 1280, h: 720 }, dsf: 1.5, w: 1920, h: 1080 },
  P: { view: { w: 450, h: 800 }, dsf: 2.4, w: 1080, h: 1920 },
};
/** A lab page has more on it than a race: the desktop's is laid out on a bigger window. */
const LAB_L = { view: { w: 1600, h: 900 }, dsf: 1.2, w: 1920, h: 1080 };
const sizeOf = (s) => (s.dept !== undefined && s.id[0] === 'L' ? LAB_L : SIZE[s.id[0]]);
const SCOUTED = { from: 5, to: 60, step: 2.5 };
const NEAR = argv.includes('--near');
/** The seconds a scout looks at: the whole race, or a frame every 0.2 s round the one chosen. */
function looks(s) {
  const { from, to, step } = NEAR ? { from: s.at - 1.2, to: s.at + 1.2, step: 0.2 } : SCOUTED;
  return Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => +(from + i * step).toFixed(2));
}

const save = (s) =>
  JSON.stringify({
    ...(s.hours ? lives()[s.hours] : { races: 40, played: 40, reborn: s.cls }),
    // the first season, wherever the model has got to: from the second on the rivals and the road's name are others
    tier: 0,
    div: s.div,
    reach: s.div,
    carry: s.carry,
    cup: { of: 4, race: s.r, pts: [] },
    garage: { cur: s.ride, owned: [...new Set([0, s.ride])] },
  });

/** A Tuesday noon outside the Christmas weeks (src/view/xmas.ts): the pictures stay up all year. */
const NOW = Date.UTC(2027, 0, 19, 12);
/** Put in the page before the game: that noon, which never moves on, and dice that fall the same every time. */
const fix = `(() => {
  const NOW = ${NOW};
  const Date0 = Date;
  window.Date = class extends Date0 { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } };
  let s = 1;
  window.__dice = (n) => { s = n; };
  Math.random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // one frame of the game, and of the page's CSS motion, which would otherwise run on the real clock; the dice are
  // thrown anew for every tick, so that nothing hangs on how many frames the page took to load
  // the clouds, the snow and the windsocks have been moving since the page loaded: put them at second t
  window.__sky = (t) => {
    const { stage, marks } = __game.view;
    if (typeof stage.time !== 'number' || (marks?.movers && typeof marks.movers.t !== 'number')) throw new Error('the clocks of the sky and the movers have moved (stage.ts, movers.ts)');
    stage.time = t;
    if (marks?.movers) marks.movers.t = t;
  };
  const ours = new WeakSet();
  let tick = -1;
  let n = 0;
  window.__step = (ms) => {
    const w = __game.world;
    n = w.tick === tick ? n + 1 : 0;
    tick = w.tick;
    __dice(tick * 64 + n + 1);
    __clock.beat(ms);
    for (const a of document.getAnimations()) {
      if (!ours.has(a)) {
        ours.add(a);
        a.pause();
        a.currentTime = 0;
        continue;
      }
      if (a.playState === 'finished') continue;
      a.currentTime += ms;
      if (a.currentTime < a.effect.getComputedTiming().endTime) continue;
      a.finish();
      // now, not at the browser's next frame: the board takes its words down on it
      if (a.animationName) a.effect.target?.dispatchEvent(new AnimationEvent('animationend', { animationName: a.animationName, bubbles: true }));
    }
  };
})();`;

/** The browsers at work side by side: one race's sim and drawing takes most of a core. */
const HANDS = 3;

class Camera {
  constructor() {
    this.b = new ShotBrowser(DIST, 1920, 1920);
    this.c = new Checks(this.b, '');
  }

  async start() {
    await this.b.start();
    await this.b.cdp('Page.addScriptToEvaluateOnNewDocument', { source: fix });
  }

  async png() {
    const { data } = await this.b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
    return Buffer.from(data, 'base64');
  }

  /** Every CSS motion of a page at its end, and one without an end at its start. */
  rest() {
    return this.b.evaluate(
      `document.getAnimations().forEach((a) => { try { a.finish(); } catch { a.pause(); a.currentTime = 0; } })`,
    );
  }

  /** Ride race `s`, calling `seen(second)` at each of the seconds in `at`. */
  async race(s, at, seen) {
    const { b, c } = this;
    const size = sizeOf(s);
    b.dsf = size.dsf;
    await b.open('bot&lang=en&quality=5', save(s), size.view);
    if (!(await c.until(BOOTED, { n: 1, tries: 1200 }))) throw new Error(`${s.id}: never reached a race`);
    const road = await b.evaluate('__game.world.div.name');
    if (road !== s.road) throw new Error(`${s.id}: on ${road}, not ${s.road}`);
    await b.evaluate('document.fonts.ready.then(() => true)');
    // to the green light, and half a tick on: there a frame is always one tick, however the loading left the clock
    const off = `(() => { for (let i = 0; i < 60; i++) { if (__game.world.countdown <= 0) { __sky(0); __step(${BEAT / 2}); return true; } __step(${BEAT}); } return false; })()`;
    for (let i = 0; !(await b.evaluate(off)); i++) if (i > 30) throw new Error(`${s.id}: never started`);
    for (const sec of at) {
      // stepped in the page, a second's frames to a call: a call for every frame is most of the time
      const there = `(() => { const w = __game.world; for (let i = 0; i < 60; i++) { if (__game.state !== 'race') return 'over'; if (w.countdown <= 0 && w.tick / 60 >= ${sec}) return true; __step(${BEAT}); } return false; })()`;
      let is = false;
      for (let i = 0; !is && i < 300; i++) is = await b.evaluate(there);
      if (is === 'over' && SCOUT) return;
      if (is !== true) throw new Error(`${s.id}: no second ${sec}`);
      await seen(sec);
    }
  }

  /** Open lab page `s` from the title card, as a player does: the lobby, then the department's plate and its page. */
  async lab(s) {
    const { b, c } = this;
    const size = sizeOf(s);
    b.dsf = size.dsf;
    const page = `[...document.querySelectorAll('.overlay')].at(-1)`;
    const lobby =
      (await toTitle(b, c, s.id, JSON.stringify(lives()[s.hours]), 'bot&lang=en&len=500&quality=5', size.view)) &&
      (await c.click('#titleinfo .morego')) &&
      (await c.until(`!!(${MORE})`));
    const door =
      lobby &&
      (!s.dept ||
        ((await c.click(`.dept[data-dept="${s.dept}"]`, MORE)) &&
          (await c.until(`!${page}.matches('.signpage, .morepage') && !!${page}.querySelector('.card')`))));
    if (!door) throw new Error(`${s.id}: the page never opened`);
    await b.evaluate('document.fonts.ready.then(() => true)');
    if (!(await c.whole())) throw new Error(`${s.id}: the page never came to rest`);
    await c.beats(60);
    await b.evaluate(`__sky(60); __clock.beat(${BEAT})`);
    await this.rest();
    await sleep(150);
  }

  /** The frames of one race on one sheet, small. */
  async sheet(name, pngs, wide) {
    const [w, h, cols] = wide ? [480, 270, 4] : [270, 480, 7];
    const cells = pngs.map(
      (p) =>
        `<figure><img src="data:image/png;base64,${p.b.toString('base64')}"><figcaption>${p.sec}</figcaption></figure>`,
    );
    const css = `body{margin:0;background:#222;color:#eee;font:14px sans-serif;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:4px}figure{margin:0}img{width:${w}px;height:${h}px;display:block}`;
    await this.b.cdp('Page.navigate', { url: 'about:blank' });
    await sleep(200);
    this.b.dsf = 1;
    const height = Math.ceil(pngs.length / cols) * (h + 22);
    await this.b.cdp('Emulation.setDeviceMetricsOverride', { width: cols * (w + 4), height, mobile: false });
    await this.b.evaluate(
      `document.documentElement.innerHTML = ${JSON.stringify(`<style>${css}</style>${cells.join('')}`)}; Promise.all([...document.images].map((i) => i.decode())).then(() => true)`,
    );
    writeFileSync(join(OUT, `sheet_${name}.png`), await this.png());
  }

  async take(s) {
    const size = sizeOf(s);
    const name = `${s.file}_${size.w}x${size.h}`;
    if (SCOUT && s.dept !== undefined) {
      const pngs = [];
      for (const dept of ['', ...Object.keys(lives()[s.hours].lab).filter((id) => !/core|lobby/.test(id))]) {
        await this.lab({ ...s, dept });
        pngs.push({ sec: dept, b: await this.png() });
        writeFileSync(join(OUT, `${s.id}_${dept || 'lobby'}.png`), pngs.at(-1).b);
      }
      await this.sheet(s.id, pngs, s.id[0] === 'L');
    } else if (s.dept !== undefined) {
      await this.lab(s);
      writeFileSync(join(OUT, `${name}.png`), await this.png());
    } else if (SCOUT) {
      const pngs = [];
      await this.race(s, looks(s), async (sec) => {
        pngs.push({ sec, b: await this.png() });
        writeFileSync(join(OUT, `${s.id}_${sec}.png`), pngs.at(-1).b);
      });
      await this.sheet(s.id, pngs, s.id[0] === 'L');
    } else await this.race(s, [s.at], async () => writeFileSync(join(OUT, `${name}.png`), await this.png()));
    console.log(`shot ${s.id} ${name}`);
  }
}

let made = null;
/** The growth model's saves for the lab pages, by hours played. */
function lives() {
  if (made) return made;
  const hours = [...new Set(SHOTS.filter((s) => s.hours).map((s) => `${s.hours}`))];
  // the week in them is the week of the pictures, whatever day it is here
  const then = `data:text/javascript,Date.now=()=>${NOW}`;
  const args = ['--import', then, '--import', 'tsx', 'scripts/ui_audit/lives.ts', ...hours];
  made = JSON.parse(execFileSync(process.execPath, args, { maxBuffer: 1e8 }));
  for (const save of Object.values(made)) {
    // what the model does not keep: every door been through, three hours in the sponsors'
    // purse, and a cup just begun, so that the page lies over a road in the morning
    const doors = Object.keys(save.lab).filter((id) => id !== 'core');
    save.lab.lobby = { told: [...doors, 'market'], seen: [...doors, 'market'] };
    save.lab.sponsor.at = NOW - 3 * 3_600_000;
    save.cup = { race: 0, pts: [] };
  }
  return made;
}

mkdirSync(OUT, { recursive: true });
const todo = SHOTS.filter((s) => !ONLY.length || ONLY.includes(s.id));
const wrong = [];
/** One browser, taking the next picture on the list until there is none. */
async function work() {
  const cam = new Camera();
  try {
    await cam.start();
    for (let s = todo.shift(); s; s = todo.shift()) await cam.take(s);
    wrong.push(...cam.b.errors);
  } catch (e) {
    wrong.push(e instanceof Error ? e.message : String(e));
  } finally {
    await cam.b.quit();
  }
}
await Promise.all(Array.from({ length: Math.min(HANDS, todo.length) }, work));
for (const e of new Set(wrong)) console.log(`WRONG ${e}`);
process.exitCode = wrong.length ? 1 : 0;
