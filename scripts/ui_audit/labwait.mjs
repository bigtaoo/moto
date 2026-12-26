// What a slow or refusing network shows of the crash lab (X02), in the languages and page sizes asked for:
//  - `wait`: the sheet over a race that waits for the lab's rules. Bad when it has no words, or its longest word is
//    wider than the page;
//  - `note`: the note over the title once the race gave up on them. Bad when it runs out of the page or is narrow
//    with words on more lines than a wider one would need, its button is under 44 px or has two lines, or it lies over the button that
//    races;
//  - `base`: the line on the results card of a race that went without them. Bad when it is not there, runs out of its
//    box, is set under 11 px, or lies over the button for the next race;
//  - `garage`: the four tabs with both word chunks refused. Bad when a button or a row's name has no words.
//
//   npm run build
//   node scripts/ui_audit/labwait.mjs dist <outdir> [--lang de,zh] [--view 748x241]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, PAGE, RACING, RESULTS, SHOWN, SUBPAGE } from '../smoke/checks.mjs';
import { VETERAN } from '../smoke/shim.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const CLASS_C = JSON.stringify({
  ...JSON.parse(VETERAN),
  races: 80,
  played: 80,
  reborn: 1,
  lab: { licence: { earned: 1 } },
});

function readWait() {
  const app = document.querySelector('#app');
  const words = app.dataset.wait ?? '';
  const css = getComputedStyle(app, '::after');
  const g = document.createElement('canvas').getContext('2d');
  g.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  const wide = Math.max(...words.split(' ').map((w) => g.measureText(w).width));
  return { ok: !!words && css.color === 'rgb(255, 255, 255)' && wide < innerWidth - 48, say: `${css.color} ${words}` };
}

function readNote() {
  const e = document.querySelector('.loadnote.on');
  if (!e) return { ok: false, say: 'no note' };
  const r = e.getBoundingClientRect();
  const a = e.querySelector('button').getBoundingClientRect();
  const race = document.querySelector('#title .primary').getBoundingClientRect();
  const out = r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight;
  const hides = r.right > race.left && r.left < race.right && r.bottom > race.top && r.top < race.bottom;
  const lines = document.createRange();
  lines.selectNodeContents(e.firstChild);
  const n = new Set([...lines.getClientRects()].map((q) => Math.round(q.top))).size;
  const narrow = n > 2 && r.width < innerWidth * 0.8 && r.width < 500;
  return {
    ok: !out && !hides && !narrow && Math.min(a.width, a.height) >= 44 && a.height < 54,
    say: `${Math.round(r.width)} wide, ${n} lines, button ${Math.round(a.height)}, out ${out} hides ${hides}`,
  };
}

function readBase() {
  const p = document.querySelector('#results .labbase');
  if (!p) return { ok: false, say: 'no line' };
  // in the middle: `nearest` leaves it at the foot, where the button that floats over the rows lies on any line
  p.scrollIntoView({ block: 'center' });
  const r = p.getBoundingClientRect();
  const n = document.querySelector('#results .again').getBoundingClientRect();
  const over = p.scrollWidth > p.clientWidth + 1 || r.left < -1 || r.right > innerWidth + 1;
  const hides = r.right > n.left && r.left < n.right && r.bottom > n.top + 1 && r.top < n.bottom - 1;
  const font = Number.parseFloat(getComputedStyle(p).fontSize);
  return { ok: r.width > 0 && !over && !hides && font >= 11, say: `over ${over} hides ${hides} ${p.textContent}` };
}

function readGarage() {
  const seen = [...document.querySelectorAll('#garage button, #garage b')].filter((e) => e.getClientRects().length);
  const blank = seen.filter((e) => !e.textContent.trim() && !e.querySelector('svg, img, canvas') && !e.ariaLabel);
  return { ok: seen.length > 4 && !blank.length, say: `${seen.length} read, blank ${blank.map((e) => e.className)}` };
}

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/labwait.mjs <dist> <outdir> [--lang de,zh] [--view 748x241]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const views = VIEWS.filter((x) => sizes.includes(`${x.w}x${x.h}`));
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let bad = 0;
let n = 0;

function said(tag, p) {
  n++;
  if (!p.ok) bad++;
  console.log(`${p.ok ? 'ok  ' : 'BAD '} ${tag.padEnd(24)} ${p.say}`);
}

/** The screen that is up, at every size asked for. */
async function sized(tag, read) {
  for (const v of views) {
    b.dsf = v.dsf;
    await b.cdp('Emulation.setDeviceMetricsOverride', { width: v.w, height: v.h, mobile: v.mobile });
    await sleep(120);
    await c.beats(4);
    said(`${tag}_${v.w}x${v.h}`, await b.evaluate(`(${read})()`));
    const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
    writeFileSync(join(OUT, `${tag}_${v.w}x${v.h}.png`), Buffer.from(data, 'base64'));
  }
}

async function wait(lang) {
  b.hold = /^labRules-/;
  await b.open(`bot&lang=${lang}&len=500`, CLASS_C, views[0]);
  const up = await c.until(`!!document.querySelector('#app.cut[data-wait]')`, { n: 1, tries: 200, real: 20 });
  // the race gives up on the rules after some seconds of the real clock, and a busy machine needs longer for the sizes
  await b.evaluate(`{ for (let i = +setTimeout(() => {}); i > 0; i--) clearTimeout(i); }`);
  await sleep(up ? 800 : 0); // the words come in after half a second
  if (up) await sized(`${lang}_wait`, readWait);
  else said(`${lang}_wait`, { ok: false, say: 'no sheet' });
  // once more, with the rules held back until the race does give up on them
  b.hold = null;
  b.release();
  b.hold = /^labRules-/;
  await b.open(`bot&lang=${lang}&len=500`, CLASS_C, views[0]);
  if (await c.until(`!!document.querySelector('.loadnote.on')`, { n: 1, tries: 600, real: 40 }))
    await sized(`${lang}_note`, readNote);
  else said(`${lang}_note`, { ok: false, say: 'no note' });
  b.hold = null;
  b.release();
}

/** To the title, off the race the bot starts at boot. */
async function home(lang) {
  await b.open(`bot&lang=${lang}&len=500`, VETERAN, views[0]);
  return (await c.until(RESULTS, { n: 30, tries: 600, real: 10 })) && (await c.resultsHome(lang));
}

async function base(lang) {
  await b.block(['*/labRules-*']);
  let up = await home(lang);
  up &&= await c.press(lang, '#titleinfo .dailygo');
  up &&= await c.until(SUBPAGE);
  up &&= await c.press(lang, '.dracego', PAGE);
  up &&= await c.until(RACING, { n: 20, tries: 300 });
  up &&= await c.until(RESULTS, { n: 120, tries: 300, real: 2 });
  up &&= await c.until(`!!document.querySelector('#results .labbase')`, { n: 2, tries: 400, real: 25 });
  if (up) await sized(`${lang}_base`, readBase);
  else said(`${lang}_base`, { ok: false, say: 'never came to the line' });
}

async function garage(lang) {
  await b.block(['*.late-*']);
  let up = await home(lang);
  up &&= await c.press(lang, '#titleinfo .garagego');
  up &&= await c.until(`${SHOWN('#garage')} && !!document.querySelector('#garage .gbody')`, {
    n: 2,
    tries: 400,
    real: 25,
  });
  if (!up) return said(`${lang}_garage`, { ok: false, say: 'did not open' });
  for (const tab of ['up', 'rides', 'looks', 'pit']) {
    const on = `!!document.querySelector('#garage button.tab.on[data-tab=${tab}]')`;
    if ((await c.click(`#garage button.tab[data-tab=${tab}]`)) && (await c.until(on, { tries: 60 })))
      await sized(`${lang}_garage_${tab}`, readGarage);
    else said(`${lang}_garage_${tab}`, { ok: false, say: 'no such tab' });
  }
}

try {
  await b.start();
  await b.cdp('Network.setCacheDisabled', { cacheDisabled: true });
  for (const lang of langs)
    for (const f of [wait, base, garage]) {
      await f(lang);
      await b.block([]);
    }
} finally {
  await b.quit();
}
// the scripts refused on purpose
const real = b.errors.filter((e) => !/Failed to load resource|ERR_BLOCKED_BY_CLIENT/.test(e));
for (const e of new Set(real)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${n} screens, ${bad} bad`);
process.exitCode = bad || real.length ? 1 : 0;
