// X04: the five places that say the clock is held (src/clock.ts), in every language and page size: the line on the
// title's Race sign, the day's page, the week's, the streak's calendar and the league's page. The save has seen a day three days
// back and has none left over. A screen is bad when the words are missing, run out of their box or are cut short.
// The pages that go by the week say no time left then (§3.3.246): what stands in its place is not to be a countdown.
//
//   npm run build
//   node scripts/ui_audit/held.mjs dist <outdir> [--lang de,zh] [--view 748x241]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, MORE, PAGE, SHOWN } from '../smoke/checks.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const SAVE = JSON.stringify({
  ...JSON.parse(CURRENT),
  races: 80,
  cup: { race: 1, pts: [8, 10, 6, 5, 4, 3, 2, 1] },
  clock: Math.floor(Date.now() / 86_400_000) - 3,
  clockLeft: 0,
  // every floor of the tower is done: its page opens on the week's ten
  lab: { ...JSON.parse(CURRENT).lab, tower: { s: '7'.repeat(200) } },
});
const TITLE = `${SHOWN('#title')} && !!document.querySelector('#title button.primary:not([disabled])') && !!document.querySelector('#titleinfo button')`;
const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
const TOP = `[...document.querySelectorAll('.overlay')].at(-1)`;

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/held.mjs <dist> <outdir> [--lang de,zh] [--view 748x241]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let bad = 0;
let n = 0;

/** The words `sel` holds: there, inside the box, on how many lines. */
async function take(tag, sel) {
  await b.evaluate('document.fonts.ready.then(() => true)');
  await c.beats(5);
  await b.evaluate(REST);
  await sleep(100);
  const p = await b.evaluate(`(() => {
    const e = ${sel};
    if (!e) return null;
    e.scrollIntoView({ block: 'nearest' });
    const q = e.getBoundingClientRect();
    return { text: e.textContent, cut: e.scrollWidth > e.clientWidth + 1, out: q.left < 0 || q.right > innerWidth, top: Math.round(q.top), h: Math.round(q.height) };
  })()`);
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
  const wrong = !p?.text || p.cut || p.out;
  n++;
  if (wrong) bad++;
  console.log(`${wrong ? 'BAD ' : 'ok  '} ${tag.padEnd(26)} ${JSON.stringify(p)}`);
}

/** Open the department `id`: `sel` is there and says no time left. `words`: it says something else instead. */
async function untold(tag, id, sel, words = false) {
  if (!(await c.until(`!!${TOP}.querySelector('.dept')`, { tries: 5 }))) await c.click('.back', TOP);
  await c.until(`!!${TOP}.querySelector('.dept')`);
  await c.click(`.dept[data-dept="${id}"]`, TOP);
  const at = `${TOP}.querySelector(${JSON.stringify(sel)})`;
  await c.until(`!!${at} || ${TOP}.matches('.signpage')`);
  if (await b.evaluate(`${TOP}.matches('.signpage')`)) {
    await c.click('button.primary', TOP);
    await c.until(`!!${at}`);
  }
  await c.whole();
  await b.evaluate(REST);
  const says = await b.evaluate(`${at}?.textContent ?? null`);
  const cut = await b.evaluate(`(() => { const e = ${at}; return !!e && e.scrollWidth > e.clientWidth + 1; })()`);
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${tag}_untold.png`), Buffer.from(data, 'base64'));
  const wrong = says === null || cut || (words ? !says || /\d\D+\d+\D*$/.test(says.replace(/1–10/, '')) : says !== '');
  n++;
  if (wrong) bad++;
  console.log(
    `${wrong ? 'BAD ' : 'ok  '} ${`${tag}_untold`.padEnd(26)} ${JSON.stringify(says)}${cut ? '  cut short' : ''}`,
  );
}

async function one(lang, view) {
  const tag = `${lang}_${view.w}x${view.h}`;
  b.dsf = view.dsf;
  const start = async () => {
    await b.open(`lang=${lang}&fakeads`, SAVE, view);
    return c.until(TITLE, { n: 1, tries: 600, real: 20 });
  };
  if (!(await start())) {
    n++;
    bad++;
    return console.log(`BAD  ${tag} the card never came`);
  }
  await sleep(500); // the words come with a chunk of their own
  await take(`${tag}_title`, `document.getElementById('best')`);
  for (const [name, tile] of [
    ['daily', '#titleinfo .dailygo'],
    ['week', '#titleinfo .wkgo'],
    ['calendar', '#titleinfo .calgo'],
  ]) {
    await c.press(name, tile);
    await c.until(`!!(${PAGE})`);
    await take(`${tag}_${name}`, `${PAGE}?.querySelector('.ptip')`);
    await c.closePage(name, TITLE);
  }
  await c.press('lobby', '#titleinfo .morego');
  await c.until(`!!(${MORE})?.querySelector('.dept')`);
  await c.click('.dept[data-dept="league"]', MORE);
  // the first visit meets the sign in front of the department
  if (await c.until(`${TOP}.matches('.signpage')`)) await c.click('button.primary', TOP);
  await c.until(`!!${TOP}.querySelector('.lgpage .lgnote')`);
  await take(`${tag}_league`, `${TOP}.querySelector('.lgpage .lgnote')`);
  await untold(`${tag}_league`, 'league', '.lghead small');
  await untold(`${tag}_hunt`, 'hunt', '.huhead small');
  await untold(`${tag}_rally`, 'rally', '.rainfo .cuphead small');
  await untold(`${tag}_tower`, 'tower', '.tosign b', true);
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
