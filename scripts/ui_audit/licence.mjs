// The licence office (G10, §3.3.191): its page in every state it has, the ceremony, and its line on the results
// card, in the languages and page sizes asked for. A screen is bad when
//  - `over`: something on the page runs out of its box or off the card;
//  - `font`: text under 11 px;
//  - `<44`: a button is under 44 px high;
//  - `green`: more green buttons than the state has (one where there is something to do, else none);
//  - `kept`: with the exam passed and in the ceremony, what stays and what comes are not both on screen at once.
//
//   npm run build
//   node scripts/ui_audit/licence.mjs dist <outdir> [--lang de,zh] [--view 748x241]
//   node scripts/ui_audit/licence.mjs dist <outdir> --flow      one promotion, from the title card to the next race

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, SHOWN } from '../smoke/checks.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { toTitle } from '../smoke/veteran.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const ALL = Array(15).fill(5);
/** A career in class `cls` with `lab` on top; its first races in the lab are long over. */
const save = (cls, more, lab = {}) =>
  JSON.stringify({
    ...JSON.parse(CURRENT),
    v: 7,
    races: 240,
    cash: 1234567,
    garage: { cur: 3, owned: [0, 1, 2, 3, 4, 5] },
    reborn: cls,
    cup: { race: 0, pts: [] },
    ...more,
    lab: { core: { played: 20 }, licence: { earned: cls }, ...lab },
  });
const STRONG = { research: { structure: ALL, strike: ALL, drive: ALL } };
const TITLED = { tier: 2, div: 4, reach: 4, endless: 1 };
/** state: [the save, green buttons, whether kept and gained must be seen together] */
const STATES = {
  locked: [save(0, { tier: 2, div: 2, reach: 2 }), 0],
  due: [save(2, { ...TITLED, cup: { race: 2, pts: [8, 10, 6, 5, 4, 3, 2, 1] } }), 1],
  // the race on the way to the title begins a cup (the button is back after it) or ends one, won
  skipwait: [save(1, { tier: 0 }, STRONG), 0],
  skip: [save(1, { tier: 0, cup: { race: 3, pts: [40, 1, 1, 1, 1, 1, 1, 1] } }, STRONG), 0],
  held: [save(4, { tier: 1 }, { licence: {} }), 0],
  legend: [save(6, { ...TITLED, endless: 3 }), 0],
  passed: [save(2, TITLED, { licence: { earned: 2, passed: true } }), 1, true],
};
const GARAGE = `${SHOWN('#garage')} && !!document.querySelector('#garage .gback')`;
const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
const PAGE = '.overlay.licpage:not(.licup)';
const UP = '.overlay.licup';
const SIGN = '.overlay.signpage';
const HAS = (sel) => `!!document.querySelector('${sel}')`;

/** Read in the page: what is wrong with the page `sel`. */
function read(sel) {
  const page = document.querySelector(sel);
  const card = page.querySelector('.card').getBoundingClientRect();
  // the unread dot sits on its plate's corner on purpose: not something that ran out
  const dots = document.createElement('style');
  dots.textContent = '.has::after { display: none !important; }';
  document.head.append(dots);
  // the results card is every department's: only the office's own line is read there
  const row = page.querySelector('.lablic');
  const seen = [...(row ? [row, ...row.querySelectorAll('*')] : page.querySelectorAll('.card *'))].filter(
    (e) => e.getClientRects().length,
  );
  const over = seen.filter((e) => {
    const q = e.getBoundingClientRect();
    if (e.closest('svg') || e.matches('.lcrays')) return false;
    return (
      (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) || q.right > card.right + 1 || q.left < card.left - 1
    );
  });
  const taps = [...(row ?? page).querySelectorAll('button, [role=button]')].filter(
    (e) => e.getClientRects().length && !e.matches('[role=button] button'),
  );
  const found = {
    over: over.map((e) => `${e.tagName}.${e.className}:${e.textContent.slice(0, 40)}`),
    font: Math.min(...seen.map((e) => Number.parseFloat(getComputedStyle(e).fontSize))),
    small: taps.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => `${e.className}`),
    green: page.querySelectorAll('button.primary').length,
    both: ['.lclist', '.lcget, .lcnew'].every((x) => {
      const l = page.querySelector(x)?.getBoundingClientRect();
      return !!l && l.top >= -1 && l.top < innerHeight - 20;
    }),
  };
  dots.remove();
  return found;
}

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/licence.mjs <dist> <outdir> [--lang de,zh] [--view 748x241]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let bad = 0;
let n = 0;

async function take(tag, sel, green, both = false) {
  await b.evaluate('document.fonts.ready.then(() => true)');
  await c.whole(); // it is drawn a part to a frame (X06)
  await c.beats(10);
  await b.evaluate(REST);
  await sleep(150);
  const p = await b.evaluate(`(${read})(${JSON.stringify(sel)})`);
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
  const wrong = p.over.length > 0 || p.font < 11 || p.small.length > 0 || p.green !== green || (both && !p.both);
  n++;
  if (wrong) bad++;
  console.log(
    `${wrong ? 'BAD ' : 'ok  '} ${tag.padEnd(24)} green ${p.green}  kept ${p.both}  font ${p.font}  <44 ${p.small}  over ${p.over.join(' | ')}`,
  );
}

function fail(tag, why) {
  n++;
  bad++;
  console.log(`BAD  ${tag} ${why}`);
}

/** The office off the garage's head, past its sign. */
async function office(tag, state, query, view) {
  if (!(await toTitle(b, c, tag, STATES[state][0], query, view))) return false;
  if (!(await c.click('#titleinfo .garagego')) || !(await c.until(GARAGE, { tries: 200 }))) return false;
  if (!(await c.click('#garage .rbopen')) || !(await c.until(`${HAS(PAGE)} || ${HAS(SIGN)}`))) return false;
  if (await b.evaluate(HAS(SIGN))) await c.click(`${SIGN} button.primary`);
  return c.until(HAS(`${PAGE} .lccard`));
}

async function one(lang, view) {
  const query = `bot&lang=${lang}&len=500&fakeads`;
  b.dsf = view.dsf;
  for (const [state, [, green, both]] of Object.entries(STATES)) {
    const tag = `${lang}_${view.w}x${view.h}_${state}`;
    if (!(await office(tag, state, query, view))) {
      fail(tag, 'the office never opened');
      continue;
    }
    await take(tag, PAGE, green, both);
    if (state !== 'passed') continue;
    if ((await c.click(`${PAGE} .lctake`)) && (await c.until(HAS(UP)))) await take(`${tag}_up`, UP, 1, true);
    else fail(tag, 'no ceremony');
  }
  await row(lang, view, query);
}

/** The line on the results card, of a career whose exam is due. */
async function row(lang, view, query) {
  const tag = `${lang}_${view.w}x${view.h}_row`;
  await b.open(query, STATES.due[0], view);
  let up = false;
  for (let i = 0; i < 1500 && !up; i++) {
    up = await b.evaluate(HAS('#results .lablic')).catch(() => false);
    if (!up) await c.beats(30).catch(() => undefined);
  }
  if (!up) return fail(tag, 'no line on the results card');
  await c.armResults();
  await b.evaluate(`document.querySelector('#results .lablic').scrollIntoView({ block: 'center' })`);
  await take(tag, '#results', 1);
}

/** The whole way once, by its buttons: the title card's exam, the race, the results' line, the licence. */
async function flow() {
  const view = VIEWS[2];
  b.dsf = view.dsf;
  const due = save(0, TITLED, STRONG); // strong; at 500 m nobody catches the examiner
  const step = (what, ok) => {
    n++;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'BAD '} flow: ${what}`);
    return ok;
  };
  const me = (expr) => b.evaluate(`((s) => ${expr})(window.__game.save)`);
  if (!step('on the title', await toTitle(b, c, 'flow', due, 'bot&lang=en&len=1600&fakeads', view))) return;
  const was = await me('({ cash: s.cash, rides: s.garage.owned.length, races: s.races })');
  if (!step('the exam is on the card', await c.click('#titleinfo .examgo'))) return;
  await c.until(`${HAS(PAGE)} || ${HAS(SIGN)}`);
  if (await b.evaluate(HAS(SIGN))) await c.click(`${SIGN} button.primary`);
  if (!step('the office opens', await c.until(HAS(`${PAGE} .lcsit`)))) return;
  await c.click(`${PAGE} .lcsit`);
  step('the exam is the race', await c.until('window.__game.save.cup.of === 1 && window.__game.state === "race"'));
  if (!(await c.raceToResults('exam'))) return step('the results', false);
  if (!step('its line on the results card', await c.until(HAS('#results .lablic')))) return;
  await take('flow_result', '#results', 1);
  if (!step('passed', await me('s.lab.licence.passed === true && s.reborn === 0'))) return;
  await c.click('#results .lablic button');
  if (!step('the office opens from it', await c.until(HAS(`${PAGE} .lctake`)))) return;
  await c.click(`${PAGE} .lctake`);
  if (!step('the ceremony', await c.until(HAS(UP)))) return;
  const now = await me('({ cls: s.reborn, cash: s.cash, rides: s.garage.owned.length, safe: s.lab.core.boxes.safe })');
  console.log(JSON.stringify({ was, now }));
  step(
    'one class up with a safe, money and rides kept',
    now.safe >= 1 && now.cls === 1 && now.cash >= was.cash && now.rides === was.rides,
  );
  await c.click(`${UP} .lcgo`);
  step('on to the next race', await c.until(`!${HAS(UP)} && window.__game.state === "race"`));
}

try {
  await b.start();
  if (process.argv.includes('--flow')) await flow();
  else
    for (const lang of langs) for (const v of VIEWS.filter((x) => sizes.includes(`${x.w}x${x.h}`))) await one(lang, v);
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${n} screens, ${bad} bad`);
process.exitCode = bad || b.errors.length ? 1 : 0;
