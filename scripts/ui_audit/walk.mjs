// A new career played on, race after race, in one page load (R10): what the results card says after each
// race, which pages come up by themselves, and what the lab holds by then. Between races it presses every
// button in the lab's rows (open the crate, close the gap), picks what a page offers, and goes on. The log is
// the point; a picture of every card and every page goes beside it.
//
//   npm run build
//   node scripts/ui_audit/walk.mjs dist <outdir> [--races 20] [--lang zh] [--view 384x636] [--save file.json]

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, RACING, RESULTS, SHOWN } from '../smoke/checks.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const args = process.argv.slice(2);
const opt = (name, other) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? other : args[i + 1];
};
const [dist, out] = args;
const RACES = Number(opt('races', 20));
const [w, h] = opt('view', '384x636').split('x').map(Number);
const view = VIEWS.find((v) => v.w === w && v.h === h) ?? { w, h, dsf: 2, mobile: true };
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });

const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
/** What is over the road, by name. */
const TOP = `[...document.querySelectorAll('.overlay')].filter((e) => !e.classList.contains('hidden') && e.getClientRects().length).map((e) => e.id || e.className)`;

/** Read in the page: the lab's rows on the card, and the save as it stands. */
function card() {
  const r = document.querySelector('#results');
  const line = (e) => e.textContent.replace(/\s+/g, ' ').trim();
  const s = window.__game.save;
  return {
    rows: [...r.querySelectorAll('.labrows > *')].map(line).filter(Boolean),
    place: window.__game.world?.player.place,
    at: `div ${s.div} tier ${s.tier} $${s.cash}`,
    core: s.lab?.core,
    depts: Object.keys(s.lab ?? {}),
  };
}

/** Read in the page: press the button in row `i` of the card. */
function row(i) {
  const e = document.querySelectorAll('#results .labrows button')[i];
  if (!e || e.disabled) return '';
  const said = e.textContent.replace(/\s+/g, ' ');
  e.click();
  return said;
}

/** Read in the page: press what the topmost page wants pressed. */
function onward(results) {
  const seen = (e) => e.getClientRects().length > 0;
  const page = [...document.querySelectorAll('.overlay.subpage, .overlay.signpage')].filter(seen).pop();
  const garage = document.querySelector('#garage');
  // the first of these that is there, in this order and not in the page's
  const first = (...sels) => sels.map((q) => page?.querySelector(q)).find(Boolean);
  const e =
    first('[data-pick]:not([disabled])', 'button.primary:not([disabled])', '.back') ??
    (results && garage && seen(garage) ? garage.querySelector('.gfirst, .primary.gback, .gback') : null) ??
    (results ? document.querySelector('#results .again') : null);
  if (!e) return page ? 'stuck' : '';
  e.click();
  return `${e.className}: ${e.textContent.replace(/\s+/g, ' ').slice(0, 40)}`;
}

const b = new ShotBrowser(resolve(dist), view.w, view.h);
b.dsf = view.dsf;
const c = new Checks(b, '');
c.mark = (name, ok, why = '') => {
  (ok ? c.passed : c.failed).push(name);
  if (!ok) console.log(`FAIL  ${name} ${why}`);
};
const call = (fn, ...given) => b.evaluate(`(${fn})(${given.map((x) => JSON.stringify(x)).join(', ')})`);
let n = 0;

async function shot(name) {
  await b.evaluate(REST);
  await c.beats(4);
  await sleep(120);
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${String(++n).padStart(3, '0')}_${name}.png`), Buffer.from(data, 'base64'));
}

async function pause() {
  await c.beats(60);
  await sleep(200);
  await c.beats(30);
}

/** Close whatever page came up over the results card. */
async function clear(race) {
  for (let i = 0; i < 6; i++) {
    const hit = await call(onward, false);
    if (!hit) return;
    console.log(`        ${hit}`);
    await pause();
    await shot(`r${race}_page`);
  }
}

async function rows(race) {
  const count = await b.evaluate(`document.querySelectorAll('#results .labrows button').length`);
  for (let i = 0; i < count; i++) {
    const said = await call(row, i);
    if (!said) continue;
    await pause();
    console.log(`      row "${said}" -> ${await b.evaluate(TOP)}`);
    await shot(`r${race}_row${i}`);
    await clear(race);
  }
}

/** On to the next race, through a garage stop or a sign in front of a department. */
async function next(race) {
  await c.click('#results .again');
  for (let i = 0; i < 8; i++) {
    await pause();
    if (await b.evaluate(`__game.state === 'race' && !(${SHOWN('#garage')})`)) return;
    if (i < 3) await shot(`r${race}_between`);
    console.log(`      between: ${await b.evaluate(TOP)} -> ${await call(onward, true)}`);
  }
}

try {
  await b.start();
  const save = opt('save') ? readFileSync(opt('save'), 'utf8') : undefined;
  await b.open(`bot&lang=${opt('lang', 'zh')}&len=500&fakeads`, save, view);
  await c.booted('walk');
  for (let race = 1; race <= RACES; race++) {
    if (!(await c.until(RACING, { n: 30, tries: 120 }))) {
      console.log(`stuck before race ${race}: ${await b.evaluate(TOP)}`);
      await shot(`stuck${race}`);
      c.failed.push(`race ${race}`);
      break;
    }
    await c.until(RESULTS, { n: 120, tries: 200, real: 2 });
    await c.armResults();
    await pause();
    const s = await call(card);
    console.log(`race ${race}: place ${s.place} ${s.at}  ${JSON.stringify(s.core)}  [${s.depts}]`);
    for (const r of s.rows) console.log(`      ${r}`);
    await shot(`r${race}_card`);
    await rows(race);
    await next(race);
  }
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
process.exitCode = b.errors.length || c.failed.length ? 1 : 0;
