// P15: the "what's new" page (src/view/lab/newsPage.ts), in the languages and page sizes asked for, for a career of
// five races (nearly all of it still shut) and one of eighty (nearly all of it open). A screen is bad when
//  - `over`: something runs out of its box or off the card, or a text is cut short;
//  - `font`: text under 11 px;
//  - `<44`: a button is under 44 px either way;
//  - `plain`: a button in the browser's own font, that is with no style of the game's;
//  - `under`: a row's button is not to the right of its words;
//  - `door`: the lobby's news door runs out of its plate, or has no dot;
//  - `rows`: a row has no words.
//
//   npm run build
//   node scripts/ui_audit/news.mjs dist <outdir> [--lang de,zh] [--view 748x241]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, MORE, SUBPAGE } from '../smoke/checks.mjs';
import { VETERAN } from '../smoke/shim.mjs';
import { toTitle } from '../smoke/veteran.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const SAVES = [5, 80].map((races) => [races, JSON.stringify({ ...JSON.parse(VETERAN), races })]);
const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;

/** Read in the page: the lobby's door. */
function door() {
  const e = document.querySelector('.morepage .newsgo');
  const s = e.querySelector('span');
  const q = e.getBoundingClientRect();
  const r = s.getBoundingClientRect();
  return e.classList.contains('has') && q.height >= 43.5 && s.scrollWidth <= s.clientWidth + 1 && r.right <= q.right;
}

/** Read in the page: what is wrong with the news page. */
function read() {
  const page = document.querySelector('.newspage');
  const card = page.querySelector('.card').getBoundingClientRect();
  const seen = [...page.querySelectorAll('.card *')].filter((e) => e.getClientRects().length && !e.closest('svg'));
  const over = seen.filter((e) => {
    const q = e.getBoundingClientRect();
    const st = getComputedStyle(e);
    const cut = st.overflowY === 'hidden' && e.scrollHeight > e.clientHeight + 1;
    const wide = e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0;
    return cut || wide || q.right > card.right + 1 || q.left < card.left - 1;
  });
  const rows = [...page.querySelectorAll('.nwrow')];
  return {
    over: over.map((e) => `${e.tagName}.${e.className}:${e.textContent.slice(0, 40)}`),
    font: Math.min(...seen.map((e) => Number.parseFloat(getComputedStyle(e).fontSize))),
    small: [...page.querySelectorAll('button')]
      .filter((e) => e.getClientRects().length)
      .filter((e) => Math.min(e.getBoundingClientRect().height, e.getBoundingClientRect().width) < 43.5)
      .map((e) => e.className || e.textContent),
    plain: [...page.querySelectorAll('button')].filter(
      (e) => getComputedStyle(e).fontFamily !== getComputedStyle(page).fontFamily,
    ).length,
    under: rows.filter((e) => {
      const at = e.querySelector('button')?.getBoundingClientRect();
      return at && at.left < e.querySelector('div').getBoundingClientRect().right;
    }).length,
    empty: rows.filter((e) => !e.querySelector('h3').textContent || !e.querySelector('p').textContent).length,
    rows: rows.length,
  };
}

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/news.mjs <dist> <outdir> [--lang de,zh] [--view 748x241]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let bad = 0;
let n = 0;

async function shot(tag) {
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
}

async function one(lang, view, races, save) {
  const tag = `${lang}_${view.w}x${view.h}_${races}`;
  b.dsf = view.dsf;
  n++;
  const up =
    (await toTitle(b, c, tag, save, `bot&lang=${lang}&len=500`, view)) &&
    (await c.click('#titleinfo .morego')) &&
    (await c.until(`!!document.querySelector('.morepage .newsgo.has')`));
  const plate = up && (await b.evaluate(`(${door})()`));
  if (!up || !(await c.click('.newsgo', MORE)) || !(await c.until(SUBPAGE))) {
    bad++;
    return console.log(`BAD  ${tag} the page never opened`);
  }
  await b.evaluate('document.fonts.ready.then(() => true)');
  await c.whole(); // it is drawn a part to a frame (X06)
  await c.beats(6);
  await b.evaluate(REST);
  await sleep(100);
  const p = await b.evaluate(`(${read})()`);
  await shot(tag);
  // the last row of the first block (in a long career the newest open ones), then the end of the list
  for (const [end, row] of [
    ['open', '[data-news=data]'],
    ['end', '.nwlist > :last-child'],
  ]) {
    await b.evaluate(`document.querySelector('.newspage ${row}').scrollIntoView({ block: 'end' }); ${REST}; true`);
    await sleep(60);
    await shot(`${tag}_${end}`);
  }
  const wrong =
    p.over.length > 0 || p.font < 11 || p.small.length > 0 || p.empty > 0 || p.plain > 0 || p.under > 0 || !plate;
  if (wrong) bad++;
  console.log(
    `${wrong ? 'BAD ' : 'ok  '} ${tag.padEnd(18)} rows ${p.rows}  font ${p.font}  <44 ${p.small}  plain ${p.plain}  under ${p.under}  door ${plate}  over ${p.over.join(' | ')}`,
  );
}

try {
  await b.start();
  for (const lang of langs)
    for (const v of VIEWS.filter((x) => sizes.includes(`${x.w}x${x.h}`)))
      for (const [races, save] of SAVES) await one(lang, v, races, save);
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${n} screens, ${bad} bad`);
process.exitCode = bad || b.errors.length ? 1 : 0;
