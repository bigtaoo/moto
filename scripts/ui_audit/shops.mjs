// P08: the ways into the store, seen: the starter pack's line and the door in the lobby, the bag beside every price
// the cash does not reach (six pages of the lab), and the store with all three sizes of cash. A thing is bad when
//  - it never comes, is under 44 px, runs off its card, or its words run out of it;
//  - it lies on another button, or the button beside it lost its words' room (they run out of it).
//
//   npm run build
//   node scripts/ui_audit/shops.mjs dist <outdir> [--lang de,zh] [--view 748x241]

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, MORE } from '../smoke/checks.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
const TOP = `[...document.querySelectorAll('.overlay.subpage')].at(-1)`;

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/shops.mjs <dist> <outdir> [--lang de,zh] [--view 748x241]',
);
const life = ['--import', 'tsx', 'scripts/ui_audit/lives.ts', '20'];
const SAVE = JSON.parse(execFileSync(process.execPath, life, { maxBuffer: 1e8 }))['20'];
const all = [...Object.keys(SAVE.lab), 'market'];
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let at = '';
const step = (name, why) => c.mark(`${at} ${name}`, !why, String(why));

/** Read in the page: what is wrong with each `sel` of the page on top, and with the buttons beside it. */
function look(sel) {
  const page = [...document.querySelectorAll('.overlay.subpage')].at(-1);
  const bad = new Set();
  const card = page.querySelector('.card').getBoundingClientRect();
  const wide = (e) =>
    [e, ...e.querySelectorAll('*')].some(
      (x) =>
        !x.closest('svg') &&
        x.clientWidth > 0 &&
        (x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 2),
    );
  const all = [...page.querySelectorAll(sel)];
  if (!all.length) return `no ${sel}`;
  for (const e of all) {
    const r = e.getBoundingClientRect();
    if (r.width < 43.5 || r.height < 43.5) bad.add(`${r.width.toFixed(0)} x ${r.height.toFixed(0)} px`);
    if (r.left < card.left || r.right > card.right) bad.add('runs off the card');
    if (wide(e)) bad.add('words run out');
    for (const o of page.querySelectorAll('button')) {
      if (o === e) continue;
      const q = o.getBoundingClientRect();
      if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1)
        if (!o.closest('.back, .labbar')) bad.add(`lies on ${o.className || o.textContent}`);
    }
    for (const o of e.parentElement.querySelectorAll('button'))
      if (o !== e && o.disabled && wide(o)) bad.add(`the words of its neighbour run out: ${o.textContent}`);
  }
  return [...bad].join('; ');
}

async function shot(name, sel) {
  if (sel) await b.evaluate(`${TOP}.querySelector(${JSON.stringify(sel)})?.scrollIntoView({ block: 'center' })`);
  await c.whole();
  await b.evaluate(REST);
  await sleep(60);
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${at}_${name}.png`), Buffer.from(data, 'base64'));
}

async function check(name, sel) {
  await c.until(`!!${TOP}?.querySelector(${JSON.stringify(sel)})`, { tries: 300 });
  await c.whole();
  step(name, await b.evaluate(`(${look})(${JSON.stringify(sel)})`));
  await shot(name, sel);
}

async function screen(lang, view) {
  at = `${lang}_${view.w}x${view.h}`;
  b.dsf = view.dsf;
  const save = { ...SAVE, cash: 5000, lab: { ...SAVE.lab, lobby: { told: all, seen: all } } };
  save.mon = { ...save.mon, starter: false, starterTold: undefined };
  await b.open(`bot&lang=${lang}&len=500&fakeads`, JSON.stringify(save), view);
  if (!((await c.booted(at)) && (await c.raceToResults(at)) && (await c.resultsHome(at)))) return;
  await c.press(`${at} More`, '#titleinfo .morego');
  await c.until(`!!${MORE}?.querySelector('.dept')`, { tries: 600, real: 10 });
  await check('lobby-line', '.shopline button');
  await check('lobby-door', '.shopgo');
  await b.evaluate(`(() => {
    const { core, gear } = __game.save.lab;
    core.data = 1_000_000;
    gear.lv = gear.lv.map(() => 40);
    __game.save.cash = 1;
  })()`);
  for (const id of ['crew', 'gear', 'market', 'sponsor', 'train', 'research']) {
    await b.evaluate(`document.querySelectorAll('.overlay.subpage:not(.morepage) .back').forEach((e) => e.click())`);
    await c.until(`!document.querySelector('.overlay.subpage:not(.morepage)')`, { tries: 20 });
    await b.evaluate(`void __game.lab('${id}')`);
    await c.until(`!!document.querySelector('.overlay.subpage:not(.morepage) .card')`, { tries: 200 });
    await check(id, '.labshop');
  }
  await b.evaluate(`void (__game.save.cash = 1234567)`);
  await b.evaluate(`document.querySelectorAll('.overlay.subpage:not(.morepage) .back').forEach((e) => e.click())`);
  await c.until(`!document.querySelector('.overlay.subpage:not(.morepage)')`, { tries: 20 });
  await c.click('.shopgo', MORE);
  await check('store', '.store .buy');
  await shot('store-top', '.cashline');
  await shot('store-end', '.buy[data-p="cash_pack_large"]');
}

try {
  await b.start();
  for (const lang of langs)
    for (const view of VIEWS.filter((v) => sizes.includes(`${v.w}x${v.h}`))) await screen(lang, view);
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(
  `\n${c.passed.length} right, ${c.failed.length} wrong${c.failed.length ? `: ${c.failed.join(' | ')}` : ''}`,
);
process.exit(c.failed.length || b.errors.length ? 1 : 0);
