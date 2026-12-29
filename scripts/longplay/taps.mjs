// §3.3.267: thousands of taps at random on whatever can be pressed, from saves of a few ages, to look for what a player
// in a hurry would find: an error on the page, a page with no way out, cash or materials below nothing or not a number, a
// save that does not read back as the one in play. Not in CI.
//
//   npx tsx scripts/longplay/taps.mjs <dist> [--save new,5,20,50] [--taps 1500] [--seed 1[,2]] [--trace 1200]
//        [--every 100] [--raw]
//
// `new` is a new player; a number is the growth model's hour-a-day life after so many hours (scripts/ui_audit/lives.ts).
// `--raw` leaves out the paints of the promotions, as the first runs did (a paint in use but not owned is then the
// made-up save's own fault). Each problem is told with the save, the seed and the tap it came at, and the taps just
// before it; `--trace n` also prints what was pressed in the twenty taps up to the n-th.
//
// The same seed goes nearly the same way, not quite (still.mjs): of two runs of 400 taps each, a new player's were the
// same to the last line; the five-hour save's pressed the same buttons, but now and then with one button more or fewer on
// the page, and once with $64 less. So a seed alone may not bring a problem back: go by the taps printed with it.
// `--every n` prints a number for all that was pressed so far, to see where two runs part.
//
// The Bridge and our server are blocked: ads and the store are the game's own stand-ins (`?fakeads`), links out and the
// button that wipes the save are never pressed.

import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseSave } from '../../src/meta.ts';
import { rebirthPaint } from '../../src/rebirth.ts';
import { Browser } from '../smoke/browser.mjs';
import { gauges } from './gauges.mjs';
import { START, boot, still } from './still.mjs';

const args = process.argv.slice(2);
const flag = (k, or) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : or);
const DIST = resolve(args[0] ?? 'dist');
const TAPS = Number(flag('taps', 1500));
const SEEDS = String(flag('seed', '1')).split(',').map(Number);
const SAVES = String(flag('save', 'new,5,20,50')).split(',');
const TRACE = Number(flag('trace', 0));
const EVERY = Number(flag('every', 0));
const RAW = args.includes('--raw');
const PER = 20; // taps in one call into the page
const HOME = 100; // taps between two walks home

/** In the page: `__taps.go(n)` presses `n` times, `__taps.home()` walks home by the ways out alone, `__taps.bad()` is
 *  what is wrong with the numbers of the save in play. */
function inPage(seed) {
  let a = (seed * 7919) >>> 0;
  const roll = () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
  const L = window.__lp;
  const WHAT = 'button, summary, select, input, [role=button], .bet, .pick, .launch';
  const NEVER = '.danger, a[href^=http], .cleargo';
  const OUT =
    '.back, .gback, .home, [data-a=home], .lx, .lback, .gfirst, .mpleave, .raquit, .mback, .lcoff, .lcskip, .close, .primary';
  const NONE = ['save.lab.box.since']; // where -1 is written for "not yet"
  const says = (e) =>
    `${e.tagName.toLowerCase()}.${String(e.className).replace(/\s+/g, '.')}${Object.entries(e.dataset)
      .map(([k, v]) => `[${k}=${v}]`)
      .join('')} "${(e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 24)}"`;
  /** What a finger could reach: on the page, on (or a scroll away), and nothing over it. */
  const reach = (what) =>
    [...document.querySelectorAll(what)].filter((e) => {
      if (e.disabled || e.matches(NEVER) || e.closest('.hidden') || !e.getClientRects().length) return false;
      const over = L.top();
      return !over || over.contains(e) || over.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING;
    });
  const hit = (e) => {
    e.scrollIntoView({ block: 'nearest' });
    const r = e.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return at && (e.contains(at) || at.contains(e));
  };
  const press = async (e) => {
    T.log.push(says(e));
    if (e.matches('.launch')) e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 9 }));
    else if (e.matches('input[type=range]')) {
      e.value = String(roll() * 100);
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    } else e.click();
    window.__clock.beats(4, 1000 / 30);
    await window.__still();
  };
  const ride = async () => {
    // the bot rides; a race is gone through quickly, with a pause now and then
    window.__clock.beats(roll() < 0.02 ? 5 : 90, 1000 / 30);
    await window.__still();
  };
  const T = {
    n: 0,
    log: [],
    async go(n) {
      for (let k = 0, idle = 0; k < n; ) {
        const all = reach(WHAT);
        const racing = window.__game.state === 'race' && !L.top();
        if (racing && roll() > 0.03) {
          await ride();
          continue;
        }
        const e = all[Math.floor(roll() * all.length)];
        if (!e || !hit(e)) {
          window.__clock.beats(4, 1000 / 30);
          await window.__still();
          if (++idle > 600) throw new Error(`nothing to press; at ${L.at()}, on top: ${L.top()?.className}`);
          continue;
        }
        idle = 0;
        k++;
        T.n++;
        await press(e);
      }
      return T.log.splice(0);
    },
    /** To the title, by the doors out only, else by whatever can be pressed. */
    async home() {
      for (let k = 0; k < 400; k++) {
        if (L.title()) return true;
        if (window.__game.state === 'race' && !L.top()) {
          await ride();
          continue;
        }
        const d = document.querySelector('#results:not(.hidden) .home')?.closest('details');
        if (d) d.open = true;
        const out = reach(k % 10 === 9 ? WHAT : OUT);
        // the last ways out first (they are the ones on top), one after the other
        const e = out[out.length - 1 - (k % Math.max(1, Math.min(out.length, 4)))];
        if (e) await press(e);
        window.__clock.beats(10, 1000 / 30);
        await window.__still();
      }
      return false;
    },
    bad() {
      const out = [];
      const walk = (x, at) => {
        if (typeof x === 'number') {
          if (!Number.isFinite(x)) out.push(`${at} is ${x}`);
          else if (x < 0 && !NONE.includes(at)) out.push(`${at} is ${x}`);
        } else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, `${at}.${k}`);
      };
      walk(window.__game.save, 'save');
      if (typeof window.__game.save.cash !== 'number') out.push('no cash');
      return out;
    },
  };
  window.__taps = T;
}

const bare = (x) => x == null || (typeof x === 'object' && !Object.keys(x).length);
const names = (x) => Array.isArray(x) && x.length > 0 && x.every((v) => typeof v === 'string');

/** Where two saves are not the same, as paths. A list of names in another order is the same, and so are nothing and an
 *  empty box. */
function apart(x, y, at = '') {
  if (x === y || (bare(x) && bare(y))) return [];
  if (names(x) && names(y)) {
    const odd = [...x.filter((v) => !y.includes(v)), ...y.filter((v) => !x.includes(v))];
    return odd.length ? [`${at}: only in one of the two: ${odd.join(', ')}`] : [];
  }
  if (x && y && typeof x === 'object' && typeof y === 'object')
    return [...new Set([...Object.keys(x), ...Object.keys(y)])].flatMap((k) => apart(x[k], y[k], `${at}.${k}`));
  return [`${at}: in play ${JSON.stringify(x)?.slice(0, 60)}, read back ${JSON.stringify(y)?.slice(0, 60)}`];
}

const PARTS = readdirSync(join(DIST, 'assets')).filter((f) => f.endsWith('.js'));
const READY = '!!(window.__lp && window.__game && __game.world)';

async function run(kind, save, seed) {
  const b = new Browser(DIST, 1280, 720);
  const found = [];
  const told = new Set();
  let tap = 0;
  let last = [];
  let reloads = 0;
  const problem = (what) => {
    const key = what.replace(/\d+/g, 'n').slice(0, 160);
    if (told.has(key)) return;
    told.add(key);
    found.push({ kind, seed, tap, what, last: last.slice(-6) });
  };
  let way = 0; // what was pressed, all of it, as one number: the same seed gives the same one
  const ready = async () => {
    await boot(b, READY, tap);
    // every part of the game now, so that a page that opens never waits for its script
    await b.evaluate(`Promise.all(${JSON.stringify(PARTS)}.map((f) => import('/assets/' + f))).then(() => __still())`);
    if (!(await b.evaluate('!!window.__taps'))) await b.evaluate(`(${inPage})(${seed + tap})`);
  };
  let seen = 0;
  const errors = () => {
    for (const e of b.errors.slice(seen)) problem(`error: ${e.split('\n').slice(0, 3).join(' | ')}`);
    seen = b.errors.length;
  };
  try {
    await b.start();
    for (const source of [gauges(), still(seed)]) await b.cdp('Page.addScriptToEvaluateOnNewDocument', { source });
    await b.open('bot&lang=en&len=300&fakeads', save);
    await ready();
    while (tap < TAPS) {
      const all = [];
      try {
        all.push(...(await b.evaluate(`__taps.go(${PER})`)));
      } catch (e) {
        // the page went and came back (another language, a restored save): in again, with the save it kept
        if (/context|navigat|Inspected target/i.test(e.message)) reloads++;
        else problem(e.message.split('\n')[0]);
        await ready();
      }
      tap += PER;
      last = [...last, ...all].slice(-20);
      for (const c of all.join()) way = (Math.imul(way, 31) + c.charCodeAt(0)) >>> 0;
      if (EVERY && tap % EVERY === 0) console.log(`   ${kind}/${seed} ${tap}: way ${way.toString(16)}`);
      if (TRACE && tap >= TRACE && tap < TRACE + PER)
        for (const l of last) console.log(`   ${kind}/${seed} ${tap}: ${l}`);
      errors();
      for (const w of await b.evaluate('__taps.bad()')) problem(w);
      if (tap % HOME) continue;
      if (!(await b.evaluate('__taps.home()'))) {
        const at = await b.evaluate('`${__lp.at()}, on top: ${__lp.top()?.className ?? "nothing"}`');
        problem(`no way home from ${at}`);
        await b.cdp('Page.reload');
        await new Promise((r) => setTimeout(r, 500));
        await ready();
        continue;
      }
      await b.evaluate('__clock.beats(30, 1000 / 30); __still()');
      const now = JSON.parse(await b.evaluate('JSON.stringify(__game.save)'));
      const kept = JSON.parse(JSON.stringify(parseSave(await b.evaluate(`localStorage.getItem('dummy-brawl-v1')`))));
      for (const d of apart(now, kept)) problem(`the save${d}`);
      errors();
    }
  } catch (e) {
    problem(`the run stopped: ${e.message.split('\n')[0]}`);
  } finally {
    await b.quit();
  }
  console.log(
    `${kind}/${seed}: ${tap} taps, ${reloads} reloads, way ${way.toString(16)}, ${found.length} kinds of trouble`,
  );
  return found;
}

/** The paints its promotions gave: src/rebirth.ts hands them over, the growth model's life only counts the promotions. */
function promoted(save) {
  const gave = Array.from({ length: save.reborn ?? 0 }, (_, i) => rebirthPaint(i + 1)).filter((p) => p >= 0);
  return { ...save, paint: { cur: 0, ...save.paint, owned: [...new Set([0, ...(save.paint?.owned ?? []), ...gave])] } };
}

const hours = SAVES.filter((s) => s !== 'new');
const lives = hours.length
  ? JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--import',
          `data:text/javascript,Date.now=()=>${START}`,
          '--import',
          'tsx',
          'scripts/ui_audit/lives.ts',
          ...hours,
        ],
        { maxBuffer: 1e8 },
      ),
    )
  : {};
const from = Date.now();
const all = [];
for (const seed of SEEDS)
  all.push(
    ...(await Promise.all(
      SAVES.map((s) => run(s, s === 'new' ? null : JSON.stringify(RAW ? lives[s] : promoted(lives[s])), seed)),
    )),
  );
for (const f of all.flat()) {
  console.log(`\n${f.kind}/${f.seed}, tap ${f.tap}: ${f.what.slice(0, 600)}`);
  for (const l of f.last) console.log(`      ${l}`);
}
console.log(`\n${all.flat().length} kinds of trouble in ${Math.round((Date.now() - from) / 1000)} s`);
process.exit(all.flat().length ? 1 : 0);
