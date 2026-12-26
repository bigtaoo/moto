// P15b (§3.3.NNN): how much of the pause menu (src/view/menu.ts) is on the screen without scrolling. One race a
// language; its menu is measured at each page size, as a phone (with the vibration row) and as a desktop window.
// The worst case is asked for: a race with a stake on "Restart". A screen is bad when
//  - `over`: the card scrolls where it must not (NO_SCROLL), or a button runs out of the page there;
//  - `<44`: a button is under 44 px either way;
//  - `wide`: a word runs out of its button or is cut short.
//
//   npm run build
//   node scripts/ui_audit/pause.mjs dist <outdir> [--lang de,zh | all] [--view 640x640] [--shots de,zh]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, RACING, SHOWN } from '../smoke/checks.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser } from './session.mjs';

const ALL = 'en,de,es,fr,id,it,ja,ko,pl,pt,ru,th,tr,vi,zh';
const SIZES = '640x640,390x844,384x636,360x640,748x241,854x384,1280x720';
/** Where every button must be on the screen at once. */
const NO_SCROLL = new Set(['640x640', '390x844', '1280x720']);

/** Read in the page. */
function read() {
  const o = document.querySelector('#paused');
  const card = o.querySelector('.card');
  const all = [...card.querySelectorAll('button')].filter((e) => e.getClientRects().length);
  const box = (e) => e.getBoundingClientRect();
  return {
    card: Math.round(box(card).height),
    all: o.scrollHeight,
    page: o.clientHeight,
    rows: all.length,
    low: Math.round(Math.max(...all.map((e) => box(e).bottom + o.scrollTop))),
    least: Math.min(...all.map((e) => Math.min(box(e).height, box(e).width))),
    wide: all
      .flatMap((e) => [e, ...e.querySelectorAll('span, b')])
      .filter((e) => e.textContent.trim() && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1)
      .map((e) => e.textContent.trim()),
    lines: all
      .filter(
        (e) =>
          e.matches('.opt') &&
          box(e.querySelector('span')).height > 2 * Number.parseFloat(getComputedStyle(e).fontSize),
      )
      .map((e) => e.textContent.trim()),
  };
}

const { dist, out, langs, sizes, flag } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/pause.mjs <dist> <outdir> [--lang de,zh] [--view 640x640] [--shots de]',
);
const views = flag('view') ? sizes : SIZES.split(',');
const shots = (flag('shots') || '').split(',');
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let bad = 0;
let n = 0;

async function measure(lang, kind) {
  await b.open(`bot&lang=${lang}&len=500`, CURRENT, { w: 640, h: 640, mobile: kind === 'phone' });
  if (!(await c.until(RACING, { n: 10, tries: 400 })) || !(await c.click('#hud .pausebtn')))
    throw new Error(`${lang}: no race to pause`);
  if (!(await c.until(SHOWN('#paused')))) throw new Error(`${lang}: no menu`);
  await b.evaluate('document.fonts.ready.then(() => true)');
  // the race of a stake has a figure on "Restart" (§3.3.215); the bot's race has none, so it is put there
  await b.evaluate(
    `document.querySelector('#paused [data-a=restart]').insertAdjacentHTML('beforeend', '<b>−$1,944,000</b>')`,
  );
  for (const size of views) {
    const [width, height] = size.split('x').map(Number);
    await b.cdp('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: kind === 'phone',
    });
    await sleep(60);
    const p = await b.evaluate(`(${read})()`);
    const over = NO_SCROLL.has(size) && (p.all > p.page || p.low > p.page);
    const wrong = over || p.least < 43.5 || p.wide.length > 0;
    n++;
    if (wrong) bad++;
    console.log(
      `${wrong ? 'BAD ' : 'ok  '} ${lang} ${kind.padEnd(7)} ${size.padEnd(8)} card ${String(p.card).padStart(4)}  content ${p.all}/${p.page}  buttons ${p.rows}, last ends at ${p.low}  least ${p.least}  wide ${p.wide.join(' | ')}  two lines ${p.lines.join(' | ')}`,
    );
    if (!shots.includes(lang)) continue;
    const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
    writeFileSync(join(OUT, `pause_${lang}_${kind}_${size}.png`), Buffer.from(data, 'base64'));
  }
}

try {
  await b.start();
  for (const lang of flag('lang') === 'all' ? ALL.split(',') : langs)
    for (const kind of ['phone', 'desktop']) await measure(lang, kind);
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${n} screens, ${bad} bad`);
process.exitCode = bad || b.errors.length ? 1 : 0;
