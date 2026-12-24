// The lab's rows on the cup's results card (G03, §3.3.180), closed and opened, in the languages and page
// sizes asked for. A screen is bad when
//  - `next`: the button for the next race is not whole in view while the rows are closed, or cannot be
//    brought there once they are open;
//  - `clear`: that button lies on the cup's route sign above it;
//  - `over`: something in the rows runs out of its box;
//  - `font`: text in the rows under 11 px;
//  - `<44`: what is tapped to open a row is under 44 px.
// The save is well behind its cup and past the races an old career is let settle in (`SETTLING`), so the gap
// row is there as soon as a department has something to sell.
//  - `gap`: it is not there.
//
//   npm run build
//   node scripts/ui_audit/labrow.mjs dist <outdir> [--lang de,zh] [--view 748x241]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, RESULTS } from '../smoke/checks.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const SAVE = JSON.stringify({
  ...JSON.parse(CURRENT),
  v: 7,
  tier: 2,
  reborn: 2,
  races: 40,
  // and the licence is its own (G10): a career that never sat an exam rides against its own power, with no gap
  lab: { core: { played: 0 }, licence: { earned: 2 } },
  cup: { race: 1, pts: [8, 10, 6, 5, 4, 3, 2, 1] },
});
const ROWS = `document.querySelector('#results .labrows')`;
const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;

/** Read in the page: what is wrong with the rows, and where the next race's button is. */
function read(reach) {
  const box = document.querySelector('#results .labrows');
  const next = document.querySelector('#results .again');
  if (reach) next.scrollIntoView({ block: 'nearest' });
  const r = next.getBoundingClientRect();
  const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const inView = r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1;
  const seen = [...box.querySelectorAll('*')].filter((e) => e.getClientRects().length);
  const b = box.getBoundingClientRect();
  const over = seen.filter((e) => {
    const q = e.getBoundingClientRect();
    return e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 ? true : q.right > b.right + 1 || q.left < b.left - 1;
  });
  return {
    gap: !!box.querySelector('.labgap'),
    next: inView && next.contains(hit),
    clear: r.top >= document.querySelector('#results .route').getBoundingClientRect().bottom - 1,
    over: over.map((e) => `${e.tagName}:${e.textContent.slice(0, 40)}`),
    font: Math.min(...seen.map((e) => Number.parseFloat(getComputedStyle(e).fontSize))),
    small: [...box.querySelectorAll('summary, button')].filter((e) => e.getBoundingClientRect().height < 43.5).length,
  };
}

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/labrow.mjs <dist> <outdir> [--lang de,zh] [--view 748x241]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let bad = 0;
let n = 0;

async function picture(name) {
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
}

async function take(tag, reach) {
  await sleep(150);
  const p = await b.evaluate(`(${read})(${reach})`);
  await picture(tag);
  const wrong = !p.gap || !p.next || !p.clear || p.over.length > 0 || p.font < 11 || p.small > 0;
  n++;
  if (wrong) bad++;
  console.log(
    `${wrong ? 'BAD ' : 'ok  '} ${tag.padEnd(18)} gap ${p.gap}  next ${p.next}  clear ${p.clear}  font ${p.font}  <44 ${p.small}  over ${p.over}`,
  );
}

async function one(lang, view) {
  const tag = `${lang}_${view.w}x${view.h}`;
  b.dsf = view.dsf;
  await b.open(`bot&lang=${lang}&len=500&fakeads`, SAVE, view);
  let up = false;
  for (let i = 0; i < 1500 && !up; i++) {
    up = await b.evaluate(RESULTS).catch(() => false);
    if (!up) await c.beats(30).catch(() => undefined);
  }
  if (up) up = await c.until(`!!${ROWS}`, { tries: 200, real: 20 });
  if (!up) {
    n++;
    bad++;
    return console.log(`BAD  ${tag} no rows on the results card`);
  }
  await c.armResults();
  await b.evaluate('document.fonts.ready.then(() => true)');
  await c.beats(30);
  await b.evaluate(REST);
  await take(`${tag}_shut`, false);
  await b.evaluate(`${ROWS}.querySelectorAll('details').forEach((d) => { d.open = true; })`);
  await take(`${tag}_open`, true);
  // and a picture of the rows themselves, which start under the fold on a phone on its side
  await b.evaluate(`${ROWS}.scrollIntoView({ block: 'end' })`);
  await sleep(150);
  await picture(`${tag}_rows`);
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
