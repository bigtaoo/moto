// The buttons that ask "Sure?", where the focus goes, and the cash on every page (X03). The other scripts here look at
// pages as they open; this one goes on to what only a tap brings up. A step is bad when
//  - a button that asks is `faint` (contrast.mjs), under 44 px, or its words run out of it;
//  - the cash is not in a page's head, is not what the save has, or the head's things lie on each other;
//  - the focus is not where the step says it stays;
//  - an ad that did not come leaves nothing said about it (its chunk is kept from the page);
//  - a page or a button of the walk never came.
//
//   npm run build
//   node scripts/ui_audit/asks.mjs dist <outdir> [--lang de,zh] [--view 748x241]
//   node scripts/ui_audit/asks.mjs dist <outdir> --feel [--view 748x241]     what a held key, four seconds without a
//                       tap and a tap on a page just come up do: English, the page sizes asked for
//   node scripts/ui_audit/asks.mjs dist <outdir> --bulk [--lang de,zh] [--view 748x241]     only the buttons for
//                       several levels at once (P12), which the first way of the three tries too

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks } from '../smoke/checks.mjs';
import { faint } from './contrast.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
const PAGE = `[...document.querySelectorAll('.overlay.subpage')].at(-1)`;
const HAS = (sel) => `!!(${PAGE})?.querySelector(${JSON.stringify(sel)})`;
const CASH = '__game.save.cash';
/** The departments whose names the results card of the first race says: all the others are told already. */
const NEW = ['tower', 'sponsor'];
/** A line of a piece of gear that can be drawn again. */
const ROLL = '.geroll:not([disabled])';
/** A rally run under way, with `slips` left. */
const RUN = (slips) =>
  `__game.save.lab.rally.run = { lv: 1, w: 0, seed: 1, at: 0, slips: ${slips}, wear: 0, picks: [], offer: [], on: false, left: 0, ad: false, stake: 0, cash: 0, pts: 0 }`;

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/asks.mjs <dist> <outdir> [--lang de,zh] [--view 748x241] [--feel | --bulk]',
);
/** How much dearer the market's new goods get every time, in percent: what the page has to say. */
const DEARER = Math.round(
  (Number(/REDRAW_GROWS = ([\d.]+)/.exec(readFileSync('src/lab/market/table.ts', 'utf8'))[1]) - 1) * 100,
);
const life = ['--import', 'tsx', 'scripts/ui_audit/lives.ts', '20'];
const SAVE = JSON.parse(execFileSync(process.execPath, life, { maxBuffer: 1e8 }))['20'];
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let at = '';

const step = (name, ok, why = '') => c.mark(`${at} ${name}`, !!ok, ok ? '' : String(why));

/** Read in the page: the head of the page on top, and what is wrong with the cash in it. */
function head() {
  const page = [...document.querySelectorAll('.overlay.subpage')].at(-1);
  const all = page.querySelectorAll('.labcash');
  if (all.length !== 1) return `${all.length} times on the page`;
  const says = all[0].textContent.replace(/\D/g, '');
  if (says !== String(Math.floor(window.__game.save.cash))) return `says ${all[0].textContent}`;
  const box = page.querySelector('.card').getBoundingClientRect();
  const parts = [...all[0].parentElement.children].filter((e) => e.getClientRects().length);
  for (const [i, e] of parts.entries()) {
    const p = e.getBoundingClientRect();
    if (p.left < box.left - 1 || p.right > box.right + 1) return `${e.className} runs off the card`;
    for (const o of parts.slice(i + 1)) {
      const q = o.getBoundingClientRect();
      const lies = p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1;
      if (lies) return `${e.className} lies on ${o.className}`;
    }
  }
  return '';
}

/** Read in the page: what is wrong with the button that asks. */
function asking() {
  const e = [...document.querySelectorAll('.overlay.subpage')].at(-1).querySelector('button.sure');
  if (!e) return 'nothing asks';
  const r = e.getBoundingClientRect();
  if (r.height < 43.5) return `${r.height.toFixed(0)} px high`;
  const over = [e, ...e.querySelectorAll('*')].find((x) => {
    const q = x.getBoundingClientRect();
    return (x.scrollWidth > x.clientWidth + 1 && x.clientWidth > 0) || q.right > r.right + 1 || q.left < r.left - 1;
  });
  return over ? `runs out: ${over.textContent}` : '';
}

async function shot(name) {
  if (!(await c.whole())) step(`${name}: all of it is there`, false, 'never at rest'); // the pictures come last (X06)
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${at}_${name}.png`), Buffer.from(data, 'base64'));
}

/** Tap `sel` as a keyboard or a mouse does: the focus is on it first (a click made by a script leaves it on Back, and
 *  then nothing is found out about where it goes). */
async function tap(sel) {
  await b.evaluate(`(${PAGE}).querySelector(${JSON.stringify(sel)})?.focus()`);
  return c.click(sel, PAGE);
}

/** Leave whatever page is up and open that of `id`, up to where `sel` is on it. */
async function open(id, sel) {
  await b.evaluate(`document.querySelectorAll('.overlay.subpage .back').forEach((e) => e.click())`);
  await c.until(`!(${PAGE})`, { tries: 20 });
  await b.evaluate(`void __game.lab(${JSON.stringify(id)})`);
  const up = await c.until(`${HAS('.card')} && ${HAS(sel)}`);
  step(`${id}: open`, up, `no ${sel}`);
  return up;
}

/** `n` frames one by one, with room for what each of them puts off to a task of its own. */
async function frames(n) {
  for (let i = 0; i < n; i++) {
    await c.beats(1);
    await sleep(10);
  }
}

/** The gear's page, on a piece with a line to draw again: it opens on the lowest worn, which may have none. */
async function gear() {
  if (!(await open('gear', '.gepiece, [data-at]'))) return false;
  await frames(20); // its parts come one to a frame (X06), the bag last
  const n = await b.evaluate(`(${PAGE}).querySelectorAll('[data-at]').length`);
  for (let i = 0; i < n && !(await b.evaluate(HAS(ROLL))); i++) {
    await b.evaluate(`(${PAGE}).querySelectorAll('[data-at]')[${i}].click()`);
    await frames(8); // it is drawn over several frames (X06)
  }
  const has = await b.evaluate(HAS(ROLL));
  step('gear: a line to draw again', has, 'on no piece');
  return has;
}

async function cash(id) {
  const why = await b.evaluate(`(${head})()`);
  step(`${id}: the cash`, !why, why);
}

/** Tap `sel` once: it asks, and can be read. */
let since = 0; // when the button was asked, on the real clock
/** The question is taken back after four seconds of the real clock (src/view/lab/sure.ts); a busy machine takes longer
 *  than that over a screenshot and thirty frames. True only then: a question gone sooner is a fault. */
const lapsed = async () => Date.now() - since > 3500 && !(await b.evaluate(HAS('button.sure')));

async function ask(id, sel) {
  await c.beats(30);
  const from = await b.evaluate(CASH);
  await b.evaluate(`(${PAGE}).querySelector(${JSON.stringify(sel)})?.scrollIntoView({ block: 'center' })`);
  let why = '';
  for (let i = 0; i < 4; i++) {
    since = Date.now();
    await c.click(sel, PAGE);
    await b.evaluate(REST);
    await sleep(120); // the button's own transition to red runs on the real clock
    why = (await b.evaluate(`(${asking})()`)) || (await b.evaluate(`(${faint})()`)).join();
    if (!why || !(await lapsed())) break;
  }
  step(`${id}: asks`, !why && from === (await b.evaluate(CASH)), why || 'one tap spent');
  await shot(id);
}

/** Load the game and ride the first race to its results. */
async function ride(lang, view) {
  at = `${lang}_${view.w}x${view.h}`;
  b.dsf = view.dsf;
  const all = [...Object.keys(SAVE.lab), 'market'];
  const lobby = { told: all.filter((id) => !NEW.includes(id)), seen: all };
  const save = { ...SAVE, cash: 5_000_000, lab: { ...SAVE.lab, lobby } };
  await b.open(`bot&lang=${lang}&len=500&fakeads`, JSON.stringify(save), view);
  return (await c.booted(at)) && (await c.raceToResults(at));
}

/** An ad whose chunk never comes: `button` on the page, then `said`. */
async function noAd(id, button, said) {
  await b.block(['*fakeAd*']);
  const from = b.errors.length;
  await c.click(button, PAGE);
  step(`${id}: an ad that did not come is told`, await c.until(HAS(said)), `no ${said}`);
  await b.evaluate(REST);
  await shot(`${id}_noad`);
  b.forgive(from, (e) => /fakeAd|ERR_BLOCKED/.test(e));
  await b.block([]);
}

/** Several levels at once (P12): each page asks, and at the second tap takes what was written on the button, once; the
 *  focus is then on the page, and not on a button that would buy one more at a press. */
async function several() {
  await b.evaluate(`(() => {
    const { core, mods, gear } = __game.save.lab;
    core.data = 1_000_000;
    for (const k of 'rwm') for (let i = 0; i < 12; i++) if (k !== 'm' || i < 8) core.cards[k + i] = 2000;
    mods.stars = {};
    mods.plates = {};
    gear?.lv?.fill(0);
    __game.save.cash = 500_000_000;
  })()`);
  const over = '.labbulk button:last-child';
  for (const [id, sel] of [
    ['mods', over],
    ['research', over],
    ['crew', over],
    ['gear', '.geup:not([data-n="1"]):not([disabled])'],
  ]) {
    if (!(await open(id, sel))) continue;
    await ask(id, sel);
    for (let i = 0; i < 4; i++) {
      await c.beats(30); // past what counts as one tap that slipped, on the page's clock
      if (!(await lapsed())) break;
      since = Date.now();
      await c.click(sel, PAGE);
    }
    const [from, says] = JSON.parse(
      await b.evaluate(
        `JSON.stringify([${CASH}, (${PAGE}).querySelector('button.sure small')?.textContent.replace(/\\s/g, '') ?? ''])`,
      ),
    );
    await b.evaluate(`(${PAGE}).querySelector('button.sure')?.focus()`);
    await c.click('button.sure', PAGE);
    await c.beats(10);
    const paid = from - (await b.evaluate(CASH));
    // the price is written as each language writes it: its figures, in their order
    const right = paid > 0 && says.replace(/\D/g, '').startsWith(String(paid));
    step(`${id}: several cost what the button says`, right, `paid ${paid}, it said ${says}`);
    const on = await b.evaluate(
      `(() => { const e = document.activeElement; return (${PAGE}).contains(e) && !e.matches('.back, .mdgo, .crgo, .rsbuy, [data-n="1"]') ? '' : e.outerHTML.slice(0, 120); })()`,
    );
    step(`${id}: the focus is on no single price`, !on, on);
    await cash(`${id}, bought`);
    await b.evaluate(REST);
    await shot(`${id}_bought`);
    // the five stars bought, the plates come with both buttons, each with less room
    const both = '.labbulk button:nth-last-child(2)';
    if (id !== 'mods') continue;
    // the page is drawn a part to a frame (X06)
    step('mods: both buttons', await c.until(HAS(both), { tries: 20 }), 'only one');
    await ask('mods_both', both);
  }
}

async function looks(lang, view) {
  if (!(await ride(lang, view))) return;
  // the results card's names of what opened
  const small = `[...document.querySelectorAll('#results .labnew button')].map((e) => Math.round(e.getBoundingClientRect().height))`;
  await c.until(`${small}.length > 0`, { tries: 60 });
  await b.evaluate(`document.querySelectorAll('#results details').forEach((d) => (d.open = true))`);
  const high = await b.evaluate(small);
  step('results: what opened is 44 px high', high.length && high.every((h) => h >= 44), `${high}`);
  if (!(await c.resultsHome(at))) return;

  if (bulk) return several();
  if (await gear()) {
    await cash('gear');
    await ask('gear', ROLL);
  }
  if (await open('market', '.mkdraw')) {
    await cash('market');
    const i = await b.evaluate(`(${PAGE}).querySelector('.mkbuy.x2:not([disabled])')?.dataset.i ?? ''`);
    await tap(`.mkbuy[data-i="${i}"]`);
    const on = `(${PAGE}).contains(document.activeElement) && document.activeElement.matches('.mkgone[data-i="${i}"]')`;
    step('market: the focus stays on the stall', i && (await c.until(on, { tries: 20 })), `stall ${i}`);
    await cash('market, bought');
    // the page is drawn a part to a frame (X06), the line under the stalls last
    await c.until(HAS('.mknote'), { tries: 20 });
    const note = await b.evaluate(`(${PAGE}).querySelector('.mknote')?.textContent ?? ''`);
    step(`market: says ${DEARER}% dearer`, note.match(/\d+/)?.[0] === String(DEARER), note);
    await ask('market', '.mkdraw');
  }
  if (await open('sponsor', '[data-swap]:not([disabled])')) await ask('sponsor', '[data-swap]:not([disabled])');
  if (await open('train', '.trback:not([disabled])')) await ask('train', '.trback:not([disabled])');
  await b.evaluate(RUN(2));
  if (await open('rally', '.raquit')) {
    await cash('rally');
    await ask('rally', '.raquit');
  }
  // out of slips, with the ad that would give one more
  await b.evaluate(RUN(0));
  if (await open('rally', '.raad')) await noAd('rally', '.raad', '.ranote.warn');
  if (await open('box', '.boxall')) await noAd('box', '.boxall', '.labnoad');
  for (const id of ['tower', 'league', 'hunt']) {
    if (!(await open(id, '.ghead'))) continue;
    await c.until(HAS('.labcash'), { tries: 20 });
    await cash(id);
    await b.evaluate(REST);
    await shot(id);
  }
  // levels' gifts that wait: once they are taken their button is gone, and the focus must not be on nothing
  await b.evaluate(`__game.save.lab.archive.got -= 10`);
  if (await open('archive', '.lvclaim')) {
    await tap('.lvclaim');
    const on = `!${HAS('.lvclaim')} && (${PAGE}).contains(document.activeElement) && document.activeElement.matches('button')`;
    step('archive: the focus stays on the page', await c.until(on, { tries: 20 }), 'nothing has it');
    await shot('archive');
  }
  await several();
  // the season is won and the examiner waits; last, as its lower class shuts layers of the research tree
  await b.evaluate(`Object.assign(__game.save, { tier: 2, div: 4, reach: 4, endless: 1, reborn: 1 })`);
  if (await open('licence', '.lccard .lcsit')) {
    const says = `(() => { const e = (${PAGE}).querySelector('.lcsit'); e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect();
      return e.matches('.primary:not([disabled])') && r.height >= 43.5 && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        && !(${PAGE}).querySelector('.lccard .lclock') && (${PAGE}).querySelectorAll('button.primary').length === 1; })()`;
    step('licence: the exam is due and can be sat', await b.evaluate(says), 'its button is not one to press');
    await shot('licence');
    await c.click('.lcsit', PAGE);
    const sat = await c.until('__game.save.cup.of === 1', { tries: 60 });
    step('licence: it is the next race', sat, 'the cup is not one race');
  }
}

/** Enter going down in the page, `repeat` for the ones a held key sends. */
const enter = (repeat = false) =>
  b.cdp('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    text: '\r',
    autoRepeat: repeat,
  });
const letGo = () =>
  b.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });

async function feel(view) {
  if (!(await ride('en', view)) || !(await c.resultsHome(at))) return;
  if (await gear()) {
    const sure = HAS('.geroll.sure');
    const from = await b.evaluate(CASH);
    const same = `${CASH} === ${from}`;
    await b.evaluate(`(${PAGE}).querySelector('${ROLL}').focus()`);
    await enter();
    for (let i = 0; i < 30; i++) {
      await enter(true);
      await c.beats(3); // 1.5 s of the page's clock in all
    }
    step(
      'Enter held down asks and does not spend',
      await b.evaluate(`${same} && ${sure}`),
      'it spent, or stopped asking',
    );
    await letGo();
    await enter();
    await letGo();
    await sleep(100); // the page answers in a task of its own (src/view/patch.ts)
    step('a second press does it', await b.evaluate(`!(${same}) && !${sure}`), 'not spent');
    const now = await b.evaluate(CASH);
    await c.beats(30);
    await c.click(ROLL, PAGE);
    const asked = await b.evaluate(sure);
    await sleep(3000);
    const still = await b.evaluate(sure);
    await sleep(1300);
    const calm = await b.evaluate(`!${sure} && ${CASH} === ${now}`);
    step('it stops asking after four seconds', asked && still && calm, `${asked} ${still} ${calm}`);
  }
  // a stage of the rally: its page comes up by itself, over the finish
  await b.evaluate(RUN(2));
  if (!(await open('rally', '.rago'))) return;
  await c.click('.rago', PAGE);
  step('rally: riding', await c.until(`__game.state === 'race' && !(${PAGE})`, { tries: 100 }));
  const up = await c.until(`!!document.querySelector('.rallypage')`, { n: 30, tries: 800, real: 2 });
  if (!up) return step('rally: the page after the stage', false, 'never came');
  await c.click('.back', PAGE);
  await enter();
  await letGo();
  step('rally: the page hears no tap as it comes', await b.evaluate(HAS('.radone')), 'a tap took it away');
  // what the departments paid is in the cash from when their rows are there
  const rows = await c.until(HAS('.rarows > *'), { n: 10, tries: 100, real: 20 });
  step('rally: the rows of the departments', rows, 'never came');
  await cash('rally, after the stage');
  await shot('rally_after');
  await sleep(700);
  await c.beats(60);
  await c.click('.back', PAGE);
  step('rally: then Back goes home', await c.until(`!(${PAGE}) && __game.state === 'title'`, { tries: 60 }));
}

const only = process.argv.includes('--feel');
const bulk = process.argv.includes('--bulk');
try {
  await b.start();
  for (const lang of only ? ['en'] : langs)
    for (const v of VIEWS.filter((x) => sizes.includes(`${x.w}x${x.h}`))) await (only ? feel(v) : looks(lang, v));
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${c.passed.length} ok, ${c.failed.length} bad`);
for (const f of c.failed) console.log(`BAD  ${f}`);
process.exitCode = c.failed.length || b.errors.length ? 1 : 0;
