// The first test crate's page (§3.3.273): the cards of the ride in use with "Fit star 2" under them, and the same page
// once the star is on. A screen is bad for what page.mjs finds on it, for pale words on a button, or when the button is
// not all on the first screen.
//
//   npm run build
//   node scripts/ui_audit/crate.mjs dist <outdir> [--lang de,zh] [--view 748x241]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, MORE } from '../smoke/checks.mjs';
import { toTitle } from '../smoke/veteran.mjs';
import { faint } from './contrast.mjs';
import { auditArgs } from './flow.mjs';
import { read } from './page.mjs';
import { REST, ShotBrowser, VIEWS } from './session.mjs';

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/crate.mjs <dist> <outdir> [--lang de,zh] [--view 748x241]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const SAVE = JSON.stringify({ v: 7, races: 2, cash: 2600, lab: { core: { played: 0, boxes: { paper: 1 } } } });
const PAGE = `[...document.querySelectorAll('.overlay')].at(-1)`;
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let n = 0;
let bad = 0;

function say(tag, wrong, what) {
  n++;
  if (wrong) bad++;
  console.log(`${wrong ? 'BAD ' : 'ok  '} ${tag.padEnd(24)} ${what}`);
}

async function take(tag, sel) {
  await b.evaluate('document.fonts.ready.then(() => true)');
  await c.beats(60);
  await b.evaluate(REST);
  await sleep(150);
  const p = await b.evaluate(`(${read})()`);
  const pale = await b.evaluate(`(${faint})()`);
  const low = await b.evaluate(
    `Math.round(${PAGE}.querySelector('${sel}').getBoundingClientRect().bottom) - innerHeight`,
  );
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
  say(
    tag,
    low > 0 || p.over.length > 0 || p.font < 11 || p.small.length > 0 || p.split.length > 0 || pale.length > 0,
    `font ${p.font}  <44 ${p.small}  faint ${pale}  split ${p.split}  under the fold ${Math.max(0, low)}  over ${p.over.join(' | ')}`,
  );
}

async function one(lang, view) {
  const tag = `${lang}_${view.w}x${view.h}`;
  b.dsf = view.dsf;
  const up =
    (await toTitle(b, c, tag, SAVE, `bot&lang=${lang}&len=500&fakeads`, view)) &&
    (await c.click('#titleinfo .morego')) &&
    (await c.until(`!!(${MORE})`)) &&
    (await c.click('.dept[data-dept="box"]', MORE)) &&
    (await c.until(`${PAGE}.matches('.signpage')`)) &&
    (await c.click('button.primary', PAGE)) &&
    (await c.until(`!!${PAGE}.querySelector('[data-pick="0"]')`)) &&
    (await c.click('[data-pick="0"]', PAGE)) &&
    (await c.until(`!!${PAGE}.querySelector('.boxfit')`));
  if (!up) return say(tag, true, 'no star to fit');
  await take(`${tag}_fit`, '.boxfit');
  const on = (await c.click('.boxfit', PAGE)) && (await c.until(`!${PAGE}.querySelector('.boxfit')`));
  if (!on) return say(tag, true, 'the star did not go on');
  await take(`${tag}_on`, '.boxhead, h2');
}

try {
  await b.start();
  for (const lang of langs)
    for (const v of sizes) {
      const [w, h] = v.split('x').map(Number);
      await one(lang, VIEWS.find((x) => x.w === w && x.h === h) ?? { w, h, dsf: 2, mobile: true });
    }
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${n} screens, ${bad} bad`);
process.exitCode = bad || b.errors.length ? 1 : 0;
