// The crash lab's lobby and the sign in front of a department (G09, §3.3.181), in the languages and page sizes
// asked for. A screen is bad when
//  - `over`: something on the page runs out of its box or off the card;
//  - `font`: text under 11 px;
//  - `<44`: a button, or a row that is one, is under 44 px high;
//  - `green`: the sign has not exactly one green button, or the lobby has any.
// The save has every department open that is built; with none built it reads the More page as it was.
//
//   npm run build
//   node scripts/ui_audit/lobby.mjs dist <outdir> [--lang de,zh] [--view 748x241]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, MORE } from '../smoke/checks.mjs';
import { VETERAN } from '../smoke/shim.mjs';
import { toTitle } from '../smoke/veteran.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const SAVE = JSON.stringify({ ...JSON.parse(VETERAN), races: 80, cash: 123456789 });
const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
const SIGN = `document.querySelector('.overlay.signpage')`;

/** Read in the page: what is wrong with the page `sel`. */
function read(sel) {
  const page = document.querySelector(sel);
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
    green: page.querySelectorAll('button.primary').length,
    // something runs on below: the pill says so (§3.3.217). A sign has none to say
    said:
      !page.matches('.morepage') ||
      [page, page.querySelector('.pbody')].every((e) => e.scrollHeight - e.clientHeight < 9) ||
      !!page.querySelector('.scrollhint')?.getClientRects().length,
    doors: page.querySelectorAll('.dept').length,
  };
  dots.remove();
  return found;
}

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/lobby.mjs <dist> <outdir> [--lang de,zh] [--view 748x241]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let bad = 0;
let n = 0;

async function take(tag, sel, green) {
  await b.evaluate('document.fonts.ready.then(() => true)');
  await c.whole(); // it is drawn a part to a frame (X06)
  await c.beats(10);
  await b.evaluate(REST);
  await sleep(150);
  const p = await b.evaluate(`(${read})(${JSON.stringify(sel)})`);
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
  const wrong = p.over.length > 0 || p.font < 11 || p.small.length > 0 || p.green !== green || !p.said;
  n++;
  if (wrong) bad++;
  console.log(
    `${wrong ? 'BAD ' : 'ok  '} ${tag.padEnd(18)} doors ${p.doors}  green ${p.green}  font ${p.font}  <44 ${p.small}  ${p.said ? '' : 'NO PILL  '}over ${p.over.join(' | ')}`,
  );
}

async function one(lang, view) {
  const tag = `${lang}_${view.w}x${view.h}`;
  b.dsf = view.dsf;
  const query = `bot&lang=${lang}&len=500&fakeads`;
  if (
    !(await toTitle(b, c, tag, SAVE, query, view)) ||
    !(await c.click('#titleinfo .morego')) ||
    !(await c.until(`!!(${MORE})`))
  ) {
    n++;
    bad++;
    return console.log(`BAD  ${tag} the lobby never opened`);
  }
  await take(`${tag}_lobby`, '.overlay.morepage', 0);
  if (!(await b.evaluate(`!!${MORE}.querySelector('.dept')`))) return;
  if ((await c.click('.dept', MORE)) && (await c.until(`!!${SIGN}`))) await take(`${tag}_sign`, '.overlay.signpage', 1);
  else {
    n++;
    bad++;
    console.log(`BAD  ${tag} no sign`);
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
