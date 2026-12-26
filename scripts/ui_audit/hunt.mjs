// The bounty hunt's race and its result (G21, §3.3.202): the bar over the road and the clock beside it, read every
// half second of a whole run the bot rides, the page that stands over the results, and the sign on the way in. The hunt's page itself is
// ./depts.mjs's. A run is bad when
//  - `meets`: the bar or the clock lies over something else the HUD shows (words, a button, a plate);
//  - `centre`: either reaches into the middle 40% x 40% of the page, where the road is;
//  - `out`: either runs off the page, or its words out of it;
//  - `font`: text under 11 px in them;
//  - on the sign before the page and on the result, what ./depts.mjs calls bad, or not exactly one green button.
//
//   npm run build
//   node scripts/ui_audit/hunt.mjs dist <outdir> [--lang de,zh] [--view 748x241] [--hours 20]

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, MORE } from '../smoke/checks.mjs';
import { toTitle } from '../smoke/veteran.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
const PAGE = `[...document.querySelectorAll('.overlay')].at(-1)`;
const HUNT = `document.querySelector('.overlay.huntpage')`;

/** Read in the page: where the bar and the clock are, and what they meet. */
function bar() {
  const mine = ['.hubar', '.hutime'].map((s) => document.querySelector(s)).filter(Boolean);
  if (mine.length < 2) return null;
  const [W, H] = [innerWidth, innerHeight];
  const shows = (el) => {
    if (!el.getClientRects().length) return false;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    }
    return true;
  };
  const own = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
  const solid = (el) => {
    const cs = getComputedStyle(el);
    return (
      el instanceof SVGSVGElement ||
      own(el) ||
      Number.parseFloat(cs.borderTopWidth) > 0 ||
      !/, 0\)$|transparent/.test(cs.backgroundColor)
    );
  };
  const others = [...document.querySelectorAll('#hud *, .mutebtn')].filter(
    (e) => !mine.some((m) => m.contains(e)) && !(e instanceof SVGElement && !(e instanceof SVGSVGElement)),
  );
  // a rider's tag goes where the rider goes, and passes behind the plates in any race: one is not counted
  const moving = (e) => !!e.closest('.tag');
  const hit = (a, b) => a.right > b.left + 1 && a.left < b.right - 1 && a.bottom > b.top + 1 && a.top < b.bottom - 1;
  const out = { meets: [], centre: false, out: false, font: 99, box: [] };
  for (const m of mine) {
    const r = m.getBoundingClientRect();
    out.box.push([r.left, r.top, r.right, r.bottom].map(Math.round));
    if (hit(r, { left: 0.3 * W, right: 0.7 * W, top: 0.3 * H, bottom: 0.7 * H })) out.centre = true;
    if (r.left < 0 || r.right > W || r.top < 0) out.out = true;
    for (const t of [m, ...m.querySelectorAll('*')].filter((e) => own(e))) {
      out.font = Math.min(out.font, Number.parseFloat(getComputedStyle(t).fontSize));
      if (t.scrollWidth > t.clientWidth + 1 && t.clientWidth) out.out = true;
    }
    for (const e of others)
      if (!moving(e) && shows(e) && solid(e) && hit(r, e.getBoundingClientRect()))
        out.meets.push(`${m.className}/${e.getAttribute('class') || e.tagName}`);
  }
  return out;
}

/** Read in the page: what is wrong with the page on top, the sign or the result. */
function result() {
  const page = [...document.querySelectorAll('.overlay')].at(-1);
  const card = page.querySelector('.card').getBoundingClientRect();
  // a gear tile's set badge hangs over its corner on purpose (as in ./depts.mjs)
  const badge = document.head.appendChild(document.createElement('style'));
  badge.textContent = '.gtile .gset { display: none !important; }';
  const seen = [...page.querySelectorAll('.card *')].filter((e) => e.getClientRects().length && !e.closest('svg'));
  const over = seen.filter((e) => {
    const q = e.getBoundingClientRect();
    return (
      (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) || q.right > card.right + 1 || q.left < card.left - 1
    );
  });
  const says = {
    over: over.map((e) => `${e.tagName}.${e.className}:${e.textContent.slice(0, 40)}`),
    font: Math.min(...seen.map((e) => Number.parseFloat(getComputedStyle(e).fontSize))),
    small: [...page.querySelectorAll('button')].filter((e) => e.getBoundingClientRect().height < 43.5).length,
    green: page.querySelectorAll('button.primary').length,
    off: page.querySelector('.huoff')?.textContent ?? '',
  };
  badge.remove();
  return says;
}

const { dist, out, langs, sizes, flag } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/hunt.mjs <dist> <outdir> [--lang de,zh] [--view 748x241] [--hours 20]',
);
const lives = ['--import', 'tsx', 'scripts/ui_audit/lives.ts', flag('hours') || '20'];
const [[, SAVE]] = Object.entries(JSON.parse(execFileSync(process.execPath, lives, { maxBuffer: 1e8 })));
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let bad = 0;

const shot = async (tag) => {
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
};
function say(tag, wrong, what) {
  if (wrong) bad++;
  console.log(`${wrong ? 'BAD ' : 'ok  '} ${tag.padEnd(22)} ${what}`);
}

/** The page on top, at rest: its picture, and what is wrong with it. */
async function read(tag) {
  await c.whole(); // it is drawn a part to a frame (X06)
  await b.evaluate(REST);
  await sleep(150);
  const p = await b.evaluate(`(${result})()`);
  await shot(tag);
  say(
    tag,
    p.over.length > 0 || p.font < 11 || p.small > 0 || p.green !== 1,
    `off ${p.off}  green ${p.green}  font ${p.font}  <44 ${p.small}  over ${p.over.join(' | ')}`,
  );
  return true;
}

/** From the title card to the hunt's page, past its sign. */
const toHunt = async (at, lang, view) =>
  (await toTitle(b, c, at, JSON.stringify(SAVE), `bot&lang=${lang}&len=500&fakeads`, view)) &&
  (await c.click('#titleinfo .morego')) &&
  (await c.until(`!!(${MORE})`)) &&
  (await c.click('.dept[data-dept="hunt"]', MORE)) &&
  (await c.until(`${PAGE}.matches('.signpage')`)) &&
  (await read(`${at}_sign`)) &&
  (await c.click('button.primary', PAGE)) &&
  (await c.until(`!!${HUNT}?.querySelector('.hugo')`));

async function one(lang, view) {
  const at = `${lang}_${view.w}x${view.h}`;
  b.dsf = view.dsf;
  if (!(await toHunt(at, lang, view))) return say(at, true, 'the page never opened');
  await c.click('.hugo', HUNT);
  if (!(await c.until(`!!document.querySelector('.hubar') && !${HUNT}`))) return say(at, true, 'no race');
  const all = { meets: new Set(), centre: false, out: false, font: 99, n: 0, box: null };
  const over = `!!${HUNT}?.querySelector('.huoff')`;
  for (let i = 0; i < 260 && !(await b.evaluate(over)); i++) {
    const r = await b.evaluate(`(${bar})()`);
    if (r) {
      all.n++;
      for (const m of r.meets) all.meets.add(m);
      all.centre ||= r.centre;
      all.out ||= r.out;
      all.font = Math.min(all.font, r.font);
      all.box = r.box;
      if ([2, 9, 16, 40, 90, 150, 186].includes(i) || (r.meets.length && all.meets.size < 4))
        await shot(`${at}_${String(i).padStart(3, '0')}`);
    }
    await c.beats(30);
    await sleep(5);
  }
  say(
    `${at} bar`,
    !all.n || all.meets.size > 0 || all.centre || all.out || all.font < 11,
    `read ${all.n}  at ${JSON.stringify(all.box)}  font ${all.font}  centre ${all.centre}  out ${all.out}  meets ${[...all.meets].join(' | ')}`,
  );
  if (!(await c.until(over, { n: 30 }))) return say(`${at} result`, true, 'never came');
  await c.beats(60);
  await read(`${at}_result`);
}

try {
  await b.start();
  for (const lang of langs) for (const v of VIEWS.filter((x) => sizes.includes(`${x.w}x${x.h}`))) await one(lang, v);
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${bad} bad`);
process.exitCode = bad || b.errors.length ? 1 : 0;
