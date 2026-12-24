// Every department's page as a player five hours in meets it (R10, §3.3.187): the save is the growth model's
// one-hour-a-day life at race 60. The page is opened from the lobby, its long list scrolled to the end for a
// second picture. A screen is bad when
//  - `over`: something on the page runs out of its box or off the card;
//  - `font`: text under 11 px;
//  - `<44`: a button is under 44 px high;
//  - it never opened.
//
//   npm run build
//   node scripts/ui_audit/depts.mjs dist <outdir> [--lang de,zh] [--view 748x241]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, MORE } from '../smoke/checks.mjs';
import { VETERAN } from '../smoke/shim.mjs';
import { toTitle } from '../smoke/veteran.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const LAB = {
  core: {
    played: 0,
    data: 1240,
    cards: { r0: 22, w3: 11, w4: 32, r2: 8, r1: 17, w5: 17, w6: 16, w1: 2, r3: 4, w0: 9 },
  },
  archive: { xp: 8311, got: 22 },
  mods: { stars: { r0: 4, w3: 2, w4: 3, r2: 2, r1: 2, w2: 3, w5: 2, w6: 2, w1: 2, r3: 3, w0: 2 } },
  research: { structure: [5, 5, 4], drive: [5, 5, 4], strike: [5, 5, 4], business: [5, 5, 3] },
  sponsor: {
    done: [10, 13, 0, 0, 0, 0],
    deals: [
      { k: 'chain', s: 0, z: 2, p: 1, x: 'iron' },
      { k: 'races', s: 1, z: 1, p: 3, x: 'cards' },
      { k: 'pan', s: 1, z: 2, p: 1, x: 'data' },
    ],
  },
};
const SAVE = JSON.stringify({ ...JSON.parse(VETERAN), v: 7, races: 60, cash: 14876, lab: LAB });
const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
const PAGE = `[...document.querySelectorAll('.overlay')].at(-1)`;

/** Read in the page: what is wrong with the page on top. */
function read() {
  const page = [...document.querySelectorAll('.overlay')].at(-1);
  const card = page.querySelector('.card').getBoundingClientRect();
  // the unread dot sits on its plate's corner on purpose: not something that ran out
  const dots = document.createElement('style');
  dots.textContent = '.has::after { display: none !important; }';
  document.head.append(dots);
  const seen = [...page.querySelectorAll('.card *')].filter((e) => e.getClientRects().length);
  const over = seen.filter((e) => {
    const q = e.getBoundingClientRect();
    if (e.closest('svg')) return false;
    return (
      (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) || q.right > card.right + 1 || q.left < card.left - 1
    );
  });
  const taps = [...page.querySelectorAll('button, [role=button]')].filter(
    (e) => e.getClientRects().length && !e.matches('[role=button] button'),
  );
  const found = {
    over: over.map((e) => `${e.tagName}.${e.className}:${e.textContent.slice(0, 40)}`),
    font: Math.min(...seen.map((e) => Number.parseFloat(getComputedStyle(e).fontSize))),
    small: taps.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => `${e.className}`),
  };
  dots.remove();
  return found;
}

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/depts.mjs <dist> <outdir> [--lang de,zh] [--view 748x241]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let bad = 0;
let n = 0;

const shot = async (tag) => {
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
};
async function take(tag) {
  await b.evaluate('document.fonts.ready.then(() => true)');
  await c.beats(10);
  await b.evaluate(REST);
  await sleep(150);
  const p = await b.evaluate(`(${read})()`);
  await shot(tag);
  const more = await b.evaluate(
    `(() => { const e = [...${PAGE}.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(x).overflowY)); if (!e) return false; e.scrollTop = 1e6; return true; })()`,
  );
  if (more) {
    await c.beats(4);
    await shot(`${tag}_end`);
  }
  say(
    tag,
    p.over.length > 0 || p.font < 11 || p.small.length > 0,
    `font ${p.font}  <44 ${p.small}  over ${p.over.join(' | ')}`,
  );
}
function say(tag, wrong, what) {
  n++;
  if (wrong) bad++;
  console.log(`${wrong ? 'BAD ' : 'ok  '} ${tag.padEnd(24)} ${what}`);
}

async function one(lang, view) {
  const at = `${lang}_${view.w}x${view.h}`;
  b.dsf = view.dsf;
  const lobby = async () =>
    (await toTitle(b, c, at, SAVE, `bot&lang=${lang}&len=500&fakeads`, view)) &&
    (await c.click('#titleinfo .morego')) &&
    (await c.until(`!!(${MORE})`));
  if (!(await lobby())) return say(at, true, 'the lobby never opened');
  const ids = await b.evaluate(`[...${MORE}.querySelectorAll('.dept')].map((e) => e.dataset.dept)`);
  if (!ids.length) say(at, true, 'no departments in the lobby');
  for (const [i, id] of ids.entries()) {
    if (i && !(await lobby())) return say(at, true, 'the lobby never opened again');
    // the first visit meets the sign in front of the department (G09): through it, to the page itself
    const through =
      (await c.click(`.dept[data-dept="${id}"]`, MORE)) &&
      (await c.until(`${PAGE}.matches('.signpage')`)) &&
      (await c.click('button.primary', PAGE)) &&
      (await c.until(`!${PAGE}.matches('.signpage, .morepage') && !!${PAGE}.querySelector('.card')`));
    if (through) await take(`${at}_${id}`);
    else say(`${at}_${id}`, true, 'never opened');
  }
}

try {
  await b.start();
  for (const lang of langs) for (const v of VIEWS.filter((x) => sizes.includes(`${x.w}x${x.h}`))) await one(lang, v);
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${n} screens, ${bad} bad`);
process.exitCode = bad || b.errors.length ? 1 : 0;
