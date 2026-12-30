// The fourth race's results card (§3.3.210): the race that opens the archive (and, up to
// §3.3.273, the mod bay with it) and pays several levels at once.
// Three pictures of it: at rest, with an achievement's banner up, with a system's banner up. Bad when
//  - `rows`: on a phone held upright the lab's rows do not all end on the first screen;
//  - `gifts`: what the levels gave takes more than one line while its plate is closed;
//  - `hides`: a banner lies on the place sign or on the money's title or sum, at any moment of its way in or out;
//  - `over`, `<44`: something in the rows runs out of its box; a plate that opens is under 44 px.
//
//   npm run build
//   node scripts/ui_audit/fourth.mjs dist <outdir> [--lang de,zh] [--view 748x241]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, RESULTS } from '../smoke/checks.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const SAVE = JSON.stringify({
  ...{ v: 6, races: 3, played: 3, cash: 1200, div: 0, garage: { cur: 0, owned: [0] } },
  cup: { race: 0, pts: [] },
});
const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
const upright = (v) => v.h > v.w;

/** Read in the page: the rows as they lie. */
function rows() {
  const box = document.querySelector('#results .labrows');
  const seen = [...box.querySelectorAll('*')].filter((e) => e.checkVisibility());
  const b = box.getBoundingClientRect();
  const gifts = [...box.querySelectorAll('.lablv li, .lvbest')].filter((e) => e.checkVisibility());
  return {
    end: Math.round(b.bottom),
    high: innerHeight,
    gifts: new Set(gifts.map((e) => Math.round(e.getBoundingClientRect().top))).size,
    over: seen
      .filter((e) => {
        const q = e.getBoundingClientRect();
        return (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) || q.right > b.right + 1 || q.left < b.left - 1;
      })
      .map((e) => `${e.tagName}:${e.textContent.slice(0, 40)}`),
    small: [...box.querySelectorAll('summary, button')].filter((e) => e.getBoundingClientRect().height < 43.5).length,
  };
}

/** Read in the page: put a banner of this shape up and look along its way for what it lies on; it is left standing. */
function banner(html, long) {
  document.getAnimations().forEach((a) => {
    try {
      a.finish();
    } catch {}
  });
  const box = document.querySelector('#results .beat');
  box.innerHTML = html;
  box.classList.toggle('long', long);
  box.classList.remove('on');
  void box.offsetWidth;
  box.classList.add('on');
  const [run] = box.getAnimations();
  run.pause();
  const all = run.effect.getComputedTiming().duration;
  const hides = new Set();
  for (let i = 0; i <= 50; i++) {
    run.currentTime = (all * i) / 50;
    if (Number(getComputedStyle(box).opacity) < 0.05) continue;
    const q = box.getBoundingClientRect();
    for (const sel of ['.dia span', '.earn > span', '.earn > b']) {
      const r = document.querySelector(`#results ${sel}`).getBoundingClientRect();
      if (q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) hides.add(sel);
    }
  }
  run.currentTime = all / 2;
  const q = box.getBoundingClientRect();
  const next = document.querySelector('#results .again').getBoundingClientRect();
  if (box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1)
    hides.add('runs out of its box');
  return { hides: [...hides], onNext: Math.max(0, Math.round(q.bottom - next.top)) };
}

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/fourth.mjs <dist> <outdir> [--lang de,zh] [--view 748x241]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let bad = 0;
let n = 0;

async function picture(name) {
  await sleep(120);
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
}
function say(tag, wrong, what) {
  n++;
  if (wrong) bad++;
  console.log(`${wrong ? 'BAD ' : 'ok  '} ${tag.padEnd(24)} ${what}`);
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
  if (!up || !(await c.until(`!!document.querySelector('#results .labrows')`, { tries: 200, real: 20 })))
    return say(tag, true, 'no rows on the results card');
  // the race's own banners first, so that none of them comes up over the pictures
  await c.beats(900);
  await sleep(200);
  await c.until(`!document.querySelector('#results .beat.on')`, { tries: 400, n: 10, real: 30 });
  await b.evaluate('document.fonts.ready.then(() => true)');
  await b.evaluate(`document.querySelector('#results').scrollTop = 0`);
  // the day's gift and races stand only on the first card of a day, and this career's fourth race is not that
  await b.evaluate(`document.querySelectorAll('#results :is(.tmrgift, .day3)').forEach((e) => e.remove())`);
  await b.evaluate(REST);
  await picture(`${tag}_card`);
  const p = await b.evaluate(`(${rows})()`);
  const under = upright(view) && p.end > p.high;
  say(
    tag,
    under || p.gifts > 1 || p.over.length > 0 || p.small > 0,
    `rows end ${p.end}/${p.high}  gifts ${p.gifts} lines  <44 ${p.small}  over ${p.over.join(' | ')}`,
  );
  const star = '<svg class="ic" viewBox="0 0 24 24"></svg>';
  for (const [kind, html, long] of [
    ['ach', `<small>Neuer Erfolg</small><b>${star} Zehn Siege am Stück</b><em>+$1,500</em>`, false],
    [
      'news',
      `<small>Neu</small><b>${star} Tagesherausforderung</b><i>Jeden Tag eine neue Strecke, gleich für alle auf der Welt.</i>`,
      true,
    ],
  ]) {
    const q = await b.evaluate(`(${banner})(${JSON.stringify(html)}, ${long})`);
    await picture(`${tag}_${kind}`);
    say(`${tag}_${kind}`, q.hides.length > 0, `hides ${q.hides.join(' ')}  over the next button by ${q.onNext} px`);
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
