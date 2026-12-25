// An old career's first look at the crash lab (§3.3.210): a save from before there was a lab, opened as its
// player does -- the title, then the lobby -- with no race in between. Forty cup races and nine hundred; and
// `known`, the nine hundred's a while on: every door been through, so the lobby says where the money goes next,
// and past the archive's sixtieth level, so the league's board and the profile show the title. A screen is bad when
//  - `dots`: the lobby of the first two has more than one plate asking for the eye at once (a ring or a dot);
//    `known` has been everywhere, and its dots are things to pick up;
//  - `over`, `font`, `<44`: as in ./depts.mjs;
//  - `line`: the lobby of the first two has no sign to the next door, or `known`'s has no line for the money;
//  - `title`: the title is not on `known`'s own line of the board and at the head of the profile;
//  - it never opened.
//
//   npm run build
//   node scripts/ui_audit/first.mjs dist <outdir> [--lang de,zh] [--view 748x241]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, MORE } from '../smoke/checks.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
const old = (races, more) => JSON.stringify({ ...JSON.parse(CURRENT), v: 6, races, played: races, ...more });
const DOORS =
  'core lobby archive box mods research sponsor licence gear rally crew trophy market train tower league hunt';
const known = { archive: { xp: 57_200, got: 65 }, lobby: { told: DOORS.split(' '), seen: DOORS.split(' ') } };
const SAVES = {
  40: old(40, { reborn: 0, tier: 1, cash: 42_000, garage: { cur: 3, owned: [0, 1, 3] } }),
  900: old(900, { reborn: 3, tier: 2, div: 3, cash: 2_400_000, garage: { cur: 5, owned: [0, 1, 2, 3, 4, 5] } }),
};
SAVES.known = JSON.stringify({ ...JSON.parse(SAVES[900]), lab: known });

/** Read in the page: what is wrong with the lobby. */
function read() {
  const page = [...document.querySelectorAll('.overlay')].at(-1);
  const card = page.querySelector('.card').getBoundingClientRect();
  const hide = document.createElement('style');
  hide.textContent = '.has::after { display: none !important; }';
  document.head.append(hide);
  const seen = [...page.querySelectorAll('.card *')].filter((e) => e.getClientRects().length);
  const over = seen.filter((e) => {
    const q = e.getBoundingClientRect();
    if (e.closest('svg, .crate')) return false; // a crate's lid is drawn wider than its box
    return (
      (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) || q.right > card.right + 1 || q.left < card.left - 1
    );
  });
  const found = {
    doors: page.querySelectorAll('.dept').length,
    dots: page.querySelectorAll('.dept.has, .dept.fresh').length,
    line: page.querySelector('.labtour, .labspend')?.className ?? '',
    title: !!page.querySelector('.lgboard .me small .ic, .metitle .ic'),
    over: over.map((e) => `${e.tagName}.${e.className}:${e.textContent.slice(0, 40)}`),
    font: Math.min(...seen.map((e) => Number.parseFloat(getComputedStyle(e).fontSize))),
    small: [...page.querySelectorAll('button, summary, [role=button]')]
      .filter((e) => e.getClientRects().length && !e.matches('[role=button] button'))
      .filter((e) => e.getBoundingClientRect().height < 43.5)
      .map((e) => e.className),
  };
  hide.remove();
  return found;
}

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/first.mjs <dist> <outdir> [--lang de,zh] [--view 748x241]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let bad = 0;
let n = 0;

async function shot(name) {
  await b.evaluate('document.fonts.ready.then(() => true)');
  await c.beats(20);
  await b.evaluate(REST);
  await sleep(150);
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
}
const say = (tag, wrong, what) => {
  n++;
  if (wrong) bad++;
  console.log(`${wrong ? 'BAD ' : 'ok  '} ${tag.padEnd(30)} ${what}`);
};

const PAGE = `[...document.querySelectorAll('.overlay')].at(-1)`;
const judge = (tag, p, wrong, what) =>
  say(
    tag,
    wrong || p.over.length > 0 || p.font < 11 || p.small.length > 0,
    `${what}  font ${p.font}  <44 ${p.small}  over ${p.over.join(' | ')}`,
  );

async function one(lang, view, races) {
  const tag = `${lang}_${view.w}x${view.h}_${races}`;
  b.dsf = view.dsf;
  await b.open(`lang=${lang}&fakeads`, SAVES[races], view);
  if (!(await c.until(`!!document.querySelector('#titleinfo .morego')`, { tries: 400, real: 30 })))
    return say(tag, true, 'no title card');
  await c.until(`document.querySelector('#titleinfo .morego').matches('.has, .fresh')`, { tries: 40 });
  // whoever has been away is welcomed back on a page of its own first: past it, as the player goes
  await c.click('.back', `document.querySelector('.overlay.subpage') ?? document.createElement('i')`);
  await shot(`${tag}_title`);
  await c.click('#titleinfo .morego');
  if (!(await c.until(`!!(${MORE}) && !!${MORE}.querySelector('.dept')`))) return say(tag, true, 'no lobby');
  await shot(`${tag}_lobby`);
  const p = await b.evaluate(`(${read})()`);
  const line = races === 'known' ? 'labspend' : 'labtour';
  judge(
    `${tag}_lobby`,
    p,
    p.line !== line || (races !== 'known' && p.dots > 1),
    `doors ${p.doors}  dots ${p.dots}  ${p.line || 'no line'}`,
  );
  if (races !== 'known') return;
  for (const [name, door, there] of [
    ['league', '.dept[data-dept="league"]', '.leaguepage .lgboard'],
    ['profile', '.profgo', '.prof .metitle, .metitle'],
  ]) {
    await c.click(door, MORE);
    if (!(await c.until(`!!document.querySelector('${there}')`))) say(`${tag}_${name}`, true, 'never opened');
    else {
      await b.evaluate(`document.querySelector('.lgboard .me')?.scrollIntoView({ block: 'center' })`);
      await shot(`${tag}_${name}`);
      const q = await b.evaluate(`(${read})()`);
      judge(`${tag}_${name}`, q, !q.title, q.title ? 'title' : 'no title');
    }
    await c.click('.back', PAGE);
  }
}

try {
  await b.start();
  for (const lang of langs)
    for (const v of VIEWS.filter((x) => sizes.includes(`${x.w}x${x.h}`)))
      for (const races of Object.keys(SAVES)) await one(lang, v, races);
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${n} screens, ${bad} bad`);
process.exitCode = bad || b.errors.length ? 1 : 0;
