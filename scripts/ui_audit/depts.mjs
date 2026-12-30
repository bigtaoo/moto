// Every department's page as a player five, twenty and fifty hours in meets it (R10, §3.3.187; R11, §3.3.196): the
// saves are the growth model's one-hour-a-day life (./lives.ts). The page is opened from the lobby, its long list
// scrolled to the end for a second picture. A screen is bad when
//  - `over`: something on the page runs out of its box or off the card;
//  - `font`: text under 11 px;
//  - `<44`: a button is under 44 px high;
//  - `faint`: a button that asks "Sure?" in words that do not stand out from it (X03, contrast.mjs);
//  - `split`: a word is broken over two lines in its middle (not asked of the languages written without spaces);
//  - it never opened.
// P12: `power` and `odds` are the pages behind the lobby's power and the crates' own button.
//
//   npm run build
//   node scripts/ui_audit/depts.mjs dist <outdir> [--lang de,zh] [--view 748x241] [--hours 5,20,50] [--only hunt]

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, MORE } from '../smoke/checks.mjs';
import { toTitle } from '../smoke/veteran.mjs';
import { faint } from './contrast.mjs';
import { auditArgs } from './flow.mjs';
import { read } from './page.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
/** A size asked for that is not one of the usual ones is a phone's. */
const viewOf = (size) => {
  const [w, h] = size.split('x').map(Number);
  return VIEWS.find((v) => v.w === w && v.h === h) ?? { w, h, dsf: 2, mobile: true };
};
const PAGE = `[...document.querySelectorAll('.overlay')].at(-1)`;

const { dist, out, langs, sizes, flag } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/depts.mjs <dist> <outdir> [--lang de,zh] [--view 748x241] [--hours 5,20,50] [--only hunt]',
);
const lives = ['--import', 'tsx', 'scripts/ui_audit/lives.ts', ...(flag('hours') || '5,20,50').split(',')];
const SAVES = Object.entries(JSON.parse(execFileSync(process.execPath, lives, { maxBuffer: 1e8 })));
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
  const whole = await c.whole();
  await c.beats(60); // the trophies are still coming down on their shelf before that
  await b.evaluate(REST);
  await sleep(150);
  const p = await b.evaluate(`(${read})()`);
  const pale = await b.evaluate(`(${faint})()`);
  await shot(tag);
  const more = await b.evaluate(
    `(() => { const e = [...${PAGE}.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(x).overflowY)); if (!e) return false; e.scrollTop = 1e6; return true; })()`,
  );
  if (more) {
    await c.beats(4);
    await sleep(100); // the strip that says there is more goes a task later (X06)
    await c.beats(4);
    await shot(`${tag}_end`);
  }
  say(
    tag,
    !whole || p.over.length > 0 || p.font < 11 || p.small.length > 0 || p.split.length > 0 || pale.length > 0,
    `font ${p.font}  <44 ${p.small}  faint ${pale}  split ${p.split}  over ${p.over.join(' | ')}${whole ? '' : '  never at rest'}`,
  );
}
function say(tag, wrong, what) {
  n++;
  if (wrong) bad++;
  console.log(`${wrong ? 'BAD ' : 'ok  '} ${tag.padEnd(24)} ${what}`);
}

async function one(lang, view, hours, save) {
  const at = `${lang}_${view.w}x${view.h}_${hours}h`;
  b.dsf = view.dsf;
  const lobby = async () =>
    (await toTitle(b, c, at, JSON.stringify(save), `bot&lang=${lang}&len=500&fakeads`, view)) &&
    (await c.click('#titleinfo .morego')) &&
    (await c.until(`!!(${MORE})`));
  if (!(await lobby())) return say(at, true, 'the lobby never opened');
  const all = await b.evaluate(`[...${MORE}.querySelectorAll('.dept')].map((e) => e.dataset.dept)`);
  const wants = (id) => !flag('only') || flag('only').split(',').includes(id);
  /** A page behind a button of the page on top; it is left again. */
  const behind = async (id, sel, page) => {
    const up = (await c.click(sel, PAGE)) && (await c.until(`${PAGE}.matches('${page}')`));
    if (!up) return say(`${at}_${id}`, true, 'never opened');
    await take(`${at}_${id}`);
    if (!((await c.click('.back', PAGE)) && (await c.until(`!${PAGE}.matches('${page}')`))))
      say(`${at}_${id}`, true, 'no way back');
  };
  const ids = all.filter((id) => wants(id) || (id === 'box' && wants('odds')));
  if (wants('power')) {
    await c.until(`!!${MORE}.querySelector('.powgo')`);
    if (flag('only')) await take(`${at}_lobby`);
    await behind('power', '.powgo', '.powpage');
  }
  if (!ids.length && !wants('power')) say(at, true, 'no departments in the lobby');
  for (const [i, id] of ids.entries()) {
    // the page's own way back to the lobby; a page without one gets the game loaded again
    const back = i && (await c.click('.back', PAGE)) && (await c.until(`${PAGE}.matches('.morepage')`, { tries: 40 }));
    if (i && !back && !(await lobby())) return say(at, true, 'the lobby never opened again');
    // the first visit meets the sign in front of the department (G09): through it, to the page itself
    const through =
      (await c.click(`.dept[data-dept="${id}"]`, MORE)) &&
      (await c.until(`${PAGE}.matches('.signpage')`)) &&
      (await c.click('button.primary', PAGE)) &&
      (await c.until(`!${PAGE}.matches('.signpage, .morepage') && !!${PAGE}.querySelector('.card')`));
    if (!through) say(`${at}_${id}`, true, 'never opened');
    else if (wants(id)) await take(`${at}_${id}`);
    if (through && id === 'box' && wants('odds')) await behind('odds', '.oddsgo', '.oddspage');
  }
}

try {
  await b.start();
  for (const lang of langs)
    for (const v of sizes.map(viewOf)) for (const [hours, save] of SAVES) await one(lang, v, hours, save);
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${n} screens, ${bad} bad`);
process.exitCode = bad || b.errors.length ? 1 : 0;
