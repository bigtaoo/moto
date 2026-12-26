// The longest task behind every kind of tap in the crash lab (X06): the production build in headless Chrome on its own
// clock, the processor held back four times, a save some hours in (scripts/ui_audit/lives.ts) with money to spend.
// Each button is pressed with a real mouse event; a trace of the main thread says how long every task was from the
// press until the page stood still again, the frames, the pictures and the layout among them (the title's scene runs on
// behind the page, as it does for a player: `idle` is what that alone costs). A tap over the limit prints what
// its longest task was made of.
//
//   npm run build
//   node scripts/frametime/labtaps.mjs dist [--only gear,mods] [--runs 1] [--hours 20] [--rate 4] [--limit 50]
//        [--budget 180] [--json out.json] [--try idea.js] [--why] [--garbage]
//
// Red (exit 1): a task over the limit, a button that was not there, or the whole thing past its budget of seconds: a
// page that hangs is cut off, never waited for. `--try`: a script run in the page before its first tap, to see what an
// idea is worth without a build. `--why`: name the script that made the browser lay the page out in the middle of a
// tap, and the functions that took the most of it (`vite build --minify false` has their names); that costs time itself, so not for the numbers. `--garbage`: what
// the loads before a page left in memory is not taken out before its taps. scripts/ui_audit/taps.mjs is the finer tool
// for one tap's script.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Browser, sleep } from '../smoke/browser.mjs';

/** Department by department: what a kind of tap is called, the buttons it goes round, how often, and what to press
 *  first if there are none of them. No button here starts a race. */
const TAPS = {
  gear: [
    ['看一件', '.gepiece:not(.on)', 4],
    ['看一格', '.geslot:not(.on)', 3],
    ['强化', '.geup:not(:disabled)', 3, '.geslot'],
    ['重洗', '.geroll:not(:disabled)', 3, '.geslot'],
    ['穿上或合成', '.gego:not(:disabled)', 2],
    ['一次强化多级', '.labbulk button:not(:disabled)', 2, '.geslot'],
  ],
  mods: [
    ['看一眼', '.mdtile:not(.on)', 6],
    ['装一颗星', '.mdgo:not(:disabled)', 3, '.mdtile.has'],
    ['一次装多颗', '.labbulk button:not(:disabled)', 2, '.mdtile.has'],
  ],
  trophy: [
    ['换档位', '[data-cls]:not([aria-pressed=true])', 4],
    ['领补发', '.trtake', 1],
    ['点奖杯', '.trstand canvas', 2],
  ],
  research: [
    ['买一级', '.rsbuy:not(:disabled)', 5],
    ['一次买多级', '.labbulk button:not(:disabled)', 2],
  ],
  sponsor: [['换合同', '[data-swap]:not(:disabled)', 3]],
  crew: [
    ['看一个人', '.crtile:not(.on)', 5],
    ['换岗位', '[data-post]:not(:disabled)', 3, '.crtile:not(.no)'],
    ['升一星', '.crgo:not(:disabled)', 2, '.crtile:not(.no)'],
    ['一次升多星', '.labbulk button:not(:disabled)', 1, '.crtile:not(.no)'],
  ],
  market: [
    ['买', '.mkbuy:not(:disabled)', 3],
    ['重抽', '.mkdraw:not(:disabled)', 3],
  ],
  train: [
    ['换一棵', '[data-tree]:not([aria-pressed=true]):not(.on)', 3],
    ['看一格', '.trnode[aria-pressed=false]', 4],
    ['点一下', '[data-learn="1"]', 3],
    ['重练', '.trback:not(:disabled)', 1],
  ],
  box: [
    ['拿一件', '[data-pick]', 2, '.boxnext'],
    ['开下一箱', '.boxnext', 1, '[data-pick]'],
    ['看概率', '.oddsgo', 1],
    ['从概率返回', '.back', 1],
  ],
  archive: [['领奖', '.lvclaim', 1, '', 'may']],
  licence: [],
  rally: [['换级别', '.ralv:not(:disabled)', 3, '', 'may']],
  tower: [['换楼层', '.tolift:not(:disabled)', 3, '', 'may']],
  league: [],
  hunt: [],
  power: [],
  news: [],
};
/** The pages that are not a department's, and the button on the More page that opens each. */
const DOORS = { power: '.powgo', news: '.newsgo' };

/** A tap is over when the page has stood still this long, ms: nothing drawn in, no animation with an end to it. */
const STILL = 200;
/** The least and the most a tap is given, ms; and the least a page that opens gets, whose words, pictures and models
 *  come in one after another. */
const LEAST = 250;
const MOST = 2500;
const OPENS = 1500;
const KEY = 'dummy-brawl-v1';

const [dist, ...rest] = process.argv.slice(2);
if (!dist) {
  console.error('usage: node scripts/frametime/labtaps.mjs <dist> [--only gear,mods] [--runs 1] [--json out.json]');
  process.exit(2);
}
const flag = (k, or) => (rest.includes(`--${k}`) ? rest[rest.indexOf(`--${k}`) + 1] : or);
const rate = Number(flag('rate', 4));
const limit = Number(flag('limit', 50));
const runs = Number(flag('runs', 1));
const only = flag('only', '') ? flag('only', '').split(',') : Object.keys(TAPS);
const why = rest.includes('--why');
const garbage = rest.includes('--garbage');
const idea = flag('try', '') ? readFileSync(flag('try', ''), 'utf8') : '';
const budget = Number(flag('budget', 60 + runs * only.length * 25));

function lifeOf(hours) {
  const args = ['--import', 'tsx', 'scripts/ui_audit/lives.ts', hours];
  const [save] = Object.values(JSON.parse(execFileSync(process.execPath, args, { maxBuffer: 1e8, timeout: 120000 })));
  save.cash = 1e9;
  save.lab.core.data = 1e7;
  // something left to raise: the slots near the start, and every training point back in hand
  save.lab.gear.lv = save.lab.gear.lv.map((n) => Math.min(n, 5));
  delete save.lab.train;
  // a pack to look through, with something to merge in it
  save.lab.gear.bag = [1, 2, 3, 4].flatMap(() => save.lab.gear.bag).slice(0, 30);
  // cards for several stars or plates at once
  save.lab.core.cards.r0 = 4000;
  // what an old career has coming in the trophy room, and cards for the crew's next stars
  save.lab.trophy.owe = { master: 20, medals: 10, feats: 10, cash: 5000 };
  for (let id = 0; id < 9; id++) save.lab.core.cards[`m${id}`] = 2000;
  return JSON.stringify(save);
}

/** In the page before the game: the save (once a load), and nothing sent to the collector or the relay. */
const seed = (save) => `(() => {
  try { localStorage.clear(); localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(save)}); } catch (e) {}
  const ours = (u) => String(u || '').includes('dx.gamestao.com');
  const fetch0 = window.fetch.bind(window);
  window.fetch = (u, o) => (ours(typeof u === 'string' ? u : u && u.url) ? Promise.resolve(new Response(null, { status: 204 })) : fetch0(u, o));
  navigator.sendBeacon = () => true;
  const WS0 = window.WebSocket;
  window.WebSocket = class extends WS0 {
    constructor(u, p) { if (ours(u)) throw new DOMException('offline', 'SecurityError'); super(u, p); }
  };
})();`;

/** In the page: the middle of the `i`th button `sel` finds, brought into view first; 0 if there is none, null if it is
 *  there and something lies over it. */
const spot = async (sel, i) => {
  const all = [...([...document.querySelectorAll('.overlay.subpage')].at(-1) ?? document).querySelectorAll(sel)];
  const b = all[(i * 7) % (all.length || 1)];
  if (!b) return 0;
  const middle = () => {
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  // the page's body scrolls in its card: what is cut off there would be a tap on the backdrop, which closes the page
  const shows = ({ x, y }) => b.contains(document.elementFromPoint(x, y));
  if (!shows(middle())) b.scrollIntoView({ block: 'center' });
  await new Promise((r) => setTimeout(r, 120));
  return shows(middle()) ? middle() : null;
};

/** In the page: wait for what a tap set going to be over. */
const settled = (least, still, most) =>
  new Promise((ok) => {
    const from = performance.now();
    let moved = from;
    const seen = new MutationObserver(() => {
      moved = performance.now();
    });
    seen.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
    const look = () => {
      const now = performance.now();
      const plays = () =>
        document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime < 1e6);
      if (now - from < most && (now - from < least || now - moved < still || plays())) return setTimeout(look, 60);
      seen.disconnect();
      ok(1);
    };
    setTimeout(look, 60);
  });

const b = new Browser(resolve(dist), 384, 636);
const out = { rate, limit, runs: [] };
const over = [];

/** Everything asked of the browser has a time limit of its own. */
const soon = (p, ms, what) => {
  let t;
  const late = new Promise((_, no) => {
    t = setTimeout(() => no(new Error(`${what}: no answer in ${ms / 1000} s`)), ms);
  });
  return Promise.race([p, late]).finally(() => clearTimeout(t));
};
const cdp = (m, p) => soon(b.cdp(m, p), 20000, m);
const ask = (js) => soon(b.evaluate(js), 20000, js.slice(0, 60));
const top = `([...document.querySelectorAll('.overlay.subpage')].at(-1) ?? null)`;
async function until(js, what) {
  for (let i = 0; i < 300; i++) {
    if (await ask(js).catch(() => false)) return;
    await sleep(50);
  }
  throw new Error(`never there: ${what}`);
}

let events = [];
/** With `--why`: what script ran, by samples, on the trace's own clock. */
let profile = null;
/** The functions of the game that took the most of `task`, all that they called with them, ms. */
function script(task) {
  if (!profile) return '';
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  for (const n of profile.nodes) for (const c of n.children ?? []) nodes.get(c).up = n;
  const by = new Map();
  let t = profile.startTime;
  profile.samples.forEach((id, i) => {
    t += profile.timeDeltas[i];
    if (t < task.ts || t > task.ts + task.dur) return;
    const ms = (profile.timeDeltas[i + 1] ?? 0) / 1000;
    const seen = new Set();
    for (let n = nodes.get(id); n; n = n.up) {
      const f = n.callFrame;
      const name = `${f.functionName || '-'}${f.url ? `@${f.url.split('/').pop().split('-')[0]}:${f.lineNumber + 1}` : ''}`;
      if (!seen.has(name) && name !== '(root)') by.set(name, (by.get(name) ?? 0) + ms);
      seen.add(name);
    }
  });
  const top = [...by].filter(([, ms]) => ms >= 2).sort((p, q) => q[1] - p[1]);
  return top.length
    ? `; script: ${top
        .slice(0, 14)
        .map(([k, ms]) => `${k} ${ms.toFixed(0)}`)
        .join(', ')}`
    : '';
}
async function traced(work) {
  events = [];
  const done = new Promise((r) => {
    const hear = (e) => {
      const m = JSON.parse(e.data);
      if (m.method === 'Tracing.dataCollected') events.push(...m.params.value);
      if (m.method !== 'Tracing.tracingComplete') return;
      b.ws.removeEventListener('message', hear);
      r();
    };
    b.ws.addEventListener('message', hear);
  });
  const includedCategories = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing', 'v8'];
  if (why) includedCategories.push('disabled-by-default-devtools.timeline.stack', 'blink', 'gpu', 'cc', 'toplevel');
  await cdp('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories } });
  if (why) {
    await cdp('Profiler.enable');
    await cdp('Profiler.setSamplingInterval', { interval: 400 });
    await cdp('Profiler.start');
  }
  try {
    await work();
  } finally {
    if (why) profile = (await cdp('Profiler.stop')).profile;
    await cdp('Tracing.end');
    await soon(done, 30000, 'the trace');
  }
}

/** Marks in the trace around one tap: only what is between them is counted. */
const mark = (name) => ask(`performance.mark(${JSON.stringify(name)}), 1`);

async function press({ x, y }) {
  const at = { x, y, button: 'left', clickCount: 1, pointerType: 'mouse' };
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...at });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at });
}

/** The tasks between the two marks of every tap, and what the longest was made of. */
function read(names) {
  const main = events.find((e) => e.name.startsWith('x06:'));
  if (!main) throw new Error('no marks in the trace');
  const mine = events.filter((e) => e.pid === main.pid && e.tid === main.tid);
  const tasks = mine.filter((e) => e.ph === 'X' && e.name === 'RunTask');
  if (!tasks.length) throw new Error('no tasks in the trace');
  const at = (m) => mine.find((e) => e.name === m)?.ts ?? NaN;
  const rows = {};
  for (const [key, name] of names) {
    const [from, to] = [at(`x06:${key}:a`), at(`x06:${key}:z`)];
    // a task that holds a mark is the script's own question
    const some = tasks.filter((t) => t.ts > from && t.ts + t.dur < to).sort((p, q) => q.dur - p.dur);
    const r = (rows[name] ??= { taps: [], what: '' });
    const ms = (some[0]?.dur ?? 0) / 1000;
    if (ms >= Math.max(0, ...r.taps)) r.what = some[0] ? inside(mine, some[0]) : '';
    r.taps.push(Math.round(ms * 10) / 10);
  }
  return rows;
}

/** With `--why`: what the task did one after the other, each with when it began and how long it took, ms. */
function order(mine, task) {
  if (!why) return '';
  const all = mine
    .filter((e) => e.ph === 'X' && SHOW.has(e.name) && e.dur >= 1500 && e.ts >= task.ts && e.ts < task.ts + task.dur)
    .sort((p, q) => p.ts - q.ts);
  return `; in order: ${all.map((e) => `${((e.ts - task.ts) / 1000).toFixed(0)} ${e.name} ${(e.dur / 1000).toFixed(0)}`).join(', ')}`;
}

const SHOW = new Set(
  'FunctionCall EventDispatch FireAnimationFrame Layout UpdateLayoutTree Paint PrePaint Layerize Commit MinorGC MajorGC EvaluateScript RunMicrotasks TimerFire V8.GC_MC_COMPLETE ParseHTML HitTest v8.compile'.split(
    ' ',
  ),
);
function inside(mine, task) {
  const by = new Map();
  for (const e of mine) {
    if (e.ph !== 'X' || !SHOW.has(e.name) || e.ts < task.ts || e.ts + e.dur > task.ts + task.dur) continue;
    const d = e.args?.data ?? {};
    const [by0] = e.args?.beginData?.stackTrace ?? [];
    const asked = by0 && `for ${by0.functionName}@${by0.url.split('/').pop()}:${by0.columnNumber}`;
    const name = [e.name, d.type, d.functionName, asked].filter(Boolean).join(' ');
    const [ms, n] = by.get(name) ?? [0, 0];
    // how many elements were styled, how many boxes were laid out
    by.set(name, [ms + e.dur / 1000, n + (e.args?.elementCount ?? e.args?.beginData?.dirtyObjects ?? 0)]);
  }
  const all = [...by].sort((p, q) => q[1][0] - p[1][0]).slice(0, 7);
  // most of it is none of these: the longest of the rest, by the name the browser gives them
  if ((all[0]?.[1][0] ?? 0) < task.dur / 2000) {
    const rest = mine.filter(
      (e) =>
        e.ph === 'X' &&
        !SHOW.has(e.name) &&
        e.name !== 'RunTask' &&
        e.ts >= task.ts &&
        e.ts + e.dur <= task.ts + task.dur,
    );
    for (const e of rest.sort((p, q) => q.dur - p.dur).slice(0, 3)) all.push([`(${e.name})`, [e.dur / 1000, 0]]);
  }
  return (
    all.map(([k, [ms, n]]) => `${k} ${ms.toFixed(0)}${n ? ` (${n})` : ''}`).join(', ') +
    order(mine, task) +
    script(task)
  );
}

/** The pages with pictures of the things: loaded afresh, for a picture taken on one page is there on the next. */
const COLD = new Set(['gear', 'mods', 'trophy', 'market', 'box']);
let loaded = false;

/** To the More page: from a fresh load, or back from the page before. */
async function toMore(id) {
  await cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (loaded && !COLD.has(id)) {
    for (let i = 0; i < 3; i++) {
      if (await ask(`!!${top}?.matches('.morepage')`)) return;
      await ask(`${top}?.querySelector('.back')?.click(), 1`);
      await sleep(200);
    }
  }
  await cdp('Page.navigate', { url: `${b.origin}/?lang=en` });
  await until(`!!document.querySelector('#titleinfo .morego')`, 'the title');
  loaded = true;
  await sleep(500);
  // a real press, as a player's: the first one of a session also starts the sound, and that is the title's to pay
  const s = await ask(`(${spot})('#titleinfo .morego', 0)`);
  if (!s) throw new Error('the way to the More page: something lies over it');
  await press(s);
  await until(`!!${top}?.matches('.morepage')`, 'the More page');
  await sleep(1200);
}

/** One page: its door on the More page, its opening, and every kind of tap on it. */
async function page(id) {
  await toMore(id);
  const door = DOORS[id] ?? `.dept[data-dept="${id}"]`;
  await until(`!!document.querySelector('.morepage ${door}')`, `the door of ${id}`);
  await sleep(300);
  if (idea) await ask(`${idea};1`);
  // the loads of the game and the pages before this one left garbage in this browser: taken out now, once, or it is in
  // the middle of some tap (90-120 ms of a MajorGC). A player's browser does that too: `--garbage` leaves it in
  if (!garbage) await cdp('HeapProfiler.collectGarbage');
  await cdp('Emulation.setCPUThrottlingRate', { rate });
  await sleep(100);
  const names = [];
  let k = 0;
  const tap = async (name, sel, i, least = LEAST, then = '') => {
    const s = await ask(`(${spot})(${JSON.stringify(sel)}, ${i})`);
    if (!s) return s;
    const key = `${id}${k++}`;
    names.push([key, name]);
    await mark(`x06:${key}:a`);
    await press(s);
    // what it opens may be on its way still (`then`), with the page standing quite still meanwhile
    if (then) await until(then, name);
    await rest(least);
    await mark(`x06:${key}:z`);
    return true;
  };
  const rest = (least = LEAST) => ask(`(${settled})(${least}, ${STILL}, ${MOST})`);
  const missing = [];
  await traced(async () => {
    names.push([`${id}idle`, 'idle']);
    await mark(`x06:${id}idle:a`);
    await sleep(400);
    await mark(`x06:${id}idle:z`);
    await tap('进门', door, 0, 500, `!!${top} && !${top}.matches('.morepage')`);
    // a first visit has the sign in front
    if (await ask(`${top}.matches('.signpage')`)) await tap('打开', 'button.primary', 0, OPENS);
    await until(`!!${top} && !${top}.matches('.signpage, .morepage')`, `the page of ${id}`);
    for (const [name, sel, n, first, may] of TAPS[id]) {
      for (let i = 0; i < n; i++) {
        for (let k = i; first && k < i + 24; k++) {
          if (await ask(`!!${top}?.querySelector(${JSON.stringify(sel)})`)) break;
          const s = await ask(`(${spot})(${JSON.stringify(first)}, ${k})`);
          if (s) await press(s);
          await rest();
        }
        const s = await tap(name, sel, i);
        if (!s) {
          if (s === null) missing.push(`${name}: something lies over it`);
          else if (!i && !may) missing.push(`${name}: no such button`);
          break;
        }
        // it asked "sure?": the answer is a tap of its own
        if (await ask(`!!${top}?.querySelector('button.sure')`)) await tap(`${name}（确认）`, 'button.sure', 0);
      }
    }
    // and out again, to the page under it, which is drawn anew if anything changed
    await tap('返回', '.back', 0, 500, `!!${top}?.matches('.morepage')`);
  });
  return { rows: read(names), missing };
}

/** Out of time: say so, take the browser down, and be red. */
const doom = setTimeout(async () => {
  console.log(`RED: over its ${budget} s, cut off`);
  setTimeout(() => process.exit(1), 5000).unref();
  await b.quit().catch(() => {});
  process.exit(1);
}, budget * 1000);

const started = Date.now();
try {
  const save = lifeOf(flag('hours', '20'));
  await b.start();
  await cdp('Emulation.setDeviceMetricsOverride', { width: 384, height: 636, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: seed(save) });
  for (let r = 0; r < runs; r++) {
    const got = {};
    out.runs.push(got);
    for (const id of only) {
      try {
        const { rows, missing } = await page(id);
        got[id] = rows;
        for (const m of missing) over.push(`${id} ${m}`);
        for (const [name, { taps, what }] of Object.entries(rows)) {
          const ms = Math.max(...taps);
          const bad = !(ms <= limit);
          if (bad) over.push(`${id} ${name}: ${ms} ms`);
          console.log(
            `${r + 1} ${id.padEnd(9)}${ms.toFixed(1).padStart(7)} ms ${bad ? 'OVER' : '    '} ${name}  [${taps.join(' ')}]${bad ? `\n${' '.repeat(24)}${what}` : ''}`,
          );
        }
      } catch (e) {
        over.push(`${id}: ${e.message}`);
        console.log(`${r + 1} ${id.padEnd(9)} RED ${e.message}`);
      }
    }
  }
  for (const e of b.errors) over.push(`page error: ${e}`);
} catch (e) {
  over.push(e.message);
} finally {
  await b.quit();
  clearTimeout(doom);
}
if (flag('json', '')) writeFileSync(flag('json', ''), JSON.stringify(out, null, 1));
console.log(`${((Date.now() - started) / 1000).toFixed(0)} s, ${rate}x held back, limit ${limit} ms`);
console.log(over.length ? `RED: ${over.length}\n  ${over.join('\n  ')}` : 'green');
process.exitCode = over.length ? 1 : 0;
