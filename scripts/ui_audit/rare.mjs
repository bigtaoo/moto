// The U07b pages' own ruler (§3.3.159): the event, the week, the streak calendar, the pass track, the profile,
// the book (every tab), the licence office off the garage, and the online page's room list and a room of our own (on a
// local relay). Each is read at the asked page sizes on the audit's returning player, and asked what the U07
// card asks (docs/界面审計/落地方案.md §6):
//  - `out`: buttons that cannot be brought whole into view -- none;
//  - `squeezed`: blocks of text with one word on every line -- none;
//  - `font`: the smallest text that shows -- 11 px or more;
//  - `green`: buttons painted solid in the guide sign's green -- one at most;
//  - `small`: buttons whose short side is under 44 px -- none;
//  - `grey` (reported, not judged): text under 15 px that is see-through (an opacity or a colour's alpha under
//    0.95 on it or a box above it) -- the "small grey text" docs/设计.md §3.3 clears.
// With --png it saves a picture of each screen.
//
//   npm run build
//   node scripts/ui_audit/rare.mjs dist <outdir> [--lang de,zh] [--view 748x241] [--png]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, SHOWN, SUBPAGE } from '../smoke/checks.mjs';
import { freePort, relay } from '../smoke/online.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { probe } from './probe.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const MAIN = JSON.stringify({
  ...JSON.parse(CURRENT),
  cup: { race: 1, pts: [8, 10, 6, 5, 4, 3, 2, 1] },
});
const TITLE = `${SHOWN('#title')} && !!document.querySelector('#title button.primary:not([disabled])') && !document.querySelector('.overlay.subpage') && !!document.querySelector('#titleinfo button')`;
const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
const inPage = (sel) => `!!document.querySelector('.overlay.subpage:not(.morepage) ${sel}')`;
const GARAGE = `${SHOWN('#garage')} && !!document.querySelector('#garage .gback')`;
const MP = `document.querySelector('.overlay.mppage')`;
/** The pages off the card: the screen, its door, what the page holds once it is up. */
const PAGES = [
  ['event', '#titleinfo .evgo', inPage('.evban b')],
  ['week', '#titleinfo .wkgo', inPage('.wkban b')],
  ['calendar', '#titleinfo .calgo', inPage('.cals .cal.now')],
  ['track', '#titleinfo .trkgo', inPage('.trows .trow')],
  ['profile', '#titleinfo .profgo', inPage('.prof .tl')],
];

/** Runs in the page (sent as source): see-through small text in the layer on top. */
function grey() {
  const hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  const root = hit?.closest('.launch, .overlay') ?? document.body;
  const alpha = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    const p = m ? m[1].split(/[ ,/]+/).filter(Boolean) : [];
    return p.length > 3 ? parseFloat(p[3]) : 1;
  };
  const ex = [];
  let n = 0;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const el = t.parentElement;
    if (!el || !t.data.trim() || el.closest('svg, script, style') || !el.getClientRects().length) continue;
    const cs = getComputedStyle(el);
    if (parseFloat(cs.fontSize) >= 15 || cs.visibility === 'hidden') continue;
    let o = alpha(cs.color);
    for (let e = el; e && e !== root.parentElement; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    // a disabled button is grey on purpose; a closed page's leftovers are not on screen
    if (o < 0.05 || el.closest('button:disabled')) continue;
    if (o < 0.95) {
      n++;
      if (ex.length < 3) ex.push(`${t.data.trim().slice(0, 24)} (${o.toFixed(2)})`);
    }
  }
  // the buttons under 44 px on their short side, by class and size (probe counts them only)
  const small = [...root.querySelectorAll('button, a[href], [role=button], summary, select, input')]
    .filter((b) => b.getClientRects().length && b.checkVisibility({ opacityProperty: true }))
    .map((b) => [b, b.getBoundingClientRect()])
    .filter(([, r]) => r.width > 0 && Math.min(r.width, r.height) < 44)
    .slice(0, 4)
    .map(([b, r]) => `${b.className || b.tagName.toLowerCase()} ${Math.round(r.width)}x${Math.round(r.height)}`);
  return { n, ex, small };
}

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? '' : (argv[i + 1] ?? '');
};
if (argv.length < 2 || argv[0].startsWith('--')) {
  console.error('usage: node scripts/ui_audit/rare.mjs <dist> <outdir> [--lang de,zh] [--view 748x241] [--png]');
  process.exit(2);
}
const OUT = resolve(argv[1]);
mkdirSync(OUT, { recursive: true });
const langs = (flag('lang') || 'de,zh').split(',');
const sizes = (flag('view') || VIEWS.map((v) => `${v.w}x${v.h}`).join(',')).split(',');
const png = argv.includes('--png');

const b = new ShotBrowser(resolve(argv[0]), 1280, 720);
const c = new Checks(b, '');
const rows = [];
const settle = async () => {
  await c.beats(20);
  await b.evaluate(REST);
};
const take = async (tag, screen) => {
  await settle();
  const p = await b.evaluate(`(${probe})()`);
  const g = await b.evaluate(`(${grey})()`);
  const row = {
    tag,
    screen,
    out: p.out,
    outEx: p.outEx[0] ?? '',
    squeezed: p.squeezed,
    squeezedEx: p.squeezedEx?.[0] ?? '',
    font: p.font?.px ?? 99,
    fontEx: p.font?.text ?? '',
    green: p.green,
    greenEx: p.greenEx.join(' | '),
    spill: p.spill,
    spillEx: p.spillEx.join(' | '),
    small: p.small,
    smallEx: g.small.join(' | '),
    grey: g.n,
    greyEx: g.ex.join(' | '),
  };
  rows.push(row);
  if (png) {
    const { data } = await b.cdp('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
    });
    writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
  }
  const ex = (v) => (v ? ` (${typeof v === 'string' ? v : JSON.stringify(v)})` : '');
  console.log(
    `${tag.padEnd(28)} out ${row.out}${row.out ? ex(row.outEx) : ''}  squeezed ${row.squeezed}${row.squeezed ? ex(row.squeezedEx) : ''}  font ${row.font}${row.font < 11 ? ex(row.fontEx) : ''}  green ${row.green}${row.green > 1 ? ex(row.greenEx) : ''}  <44 ${row.small}${row.small ? ex(row.smallEx) : ''}  grey ${row.grey}${row.grey ? ex(row.greyEx) : ''}  spill ${row.spill}${row.spill ? ex(row.spillEx) : ''}`,
  );
};
const fail = (tag, why) => {
  console.log(`FAIL  ${tag}: ${why}`);
  rows.push({ tag, fail: true });
};

const port = await freePort();
const r = await relay(port);
if (!r.up) console.log(`no relay (the online screens will fail): ${r.said().slice(-300)}`);
try {
  await b.start();
  for (const lang of langs)
    for (const view of VIEWS.filter((v) => sizes.includes(`${v.w}x${v.h}`))) {
      b.dsf = view.dsf;
      const at = `${lang}_${view.w}x${view.h}`;
      await b.open(`lang=${lang}&fakeads&relay=ws://127.0.0.1:${port}`, MAIN, view);
      if (!(await c.until(TITLE, { n: 1, tries: 600, real: 20 }))) {
        fail(at, 'the title never came');
        continue;
      }
      await b.evaluate('document.fonts.ready.then(() => true)');
      await sleep(200);
      for (const [screen, door, ready] of PAGES) {
        if ((await c.press(screen, door)) && (await c.until(`${SUBPAGE} && ${ready}`))) {
          if (screen === 'track') await sleep(100);
          await take(`${at}_${screen}`, screen);
        } else fail(`${at}_${screen}`, `${door} opened no page`);
        await c.closePage(screen, TITLE);
      }
      // the book, every tab
      if ((await c.press('book', '#titleinfo .achsgo')) && (await c.until(`${SUBPAGE} && ${inPage('.book .pg *')}`))) {
        const tabs = await b.evaluate(`[...document.querySelectorAll('.book .tabs button')].map((x) => x.dataset.p)`);
        for (const p of tabs) {
          await c.click(`.book .tabs button[data-p="${p}"]`);
          await c.until(`!!document.querySelector('.book .tabs button.on[data-p="${p}"]')`, { tries: 60 });
          await take(`${at}_book_${p}`, `book_${p}`);
        }
      } else fail(`${at}_book`, 'the book opened no page');
      await c.closePage('book', TITLE);
      // the licence office off the garage's head
      const RB = '.overlay.subpage.licpage';
      const SIGN = '.overlay.signpage .primary'; // in front of the page on the first visit
      if (
        (await c.press('garage', '#titleinfo .garagego')) &&
        (await c.until(GARAGE, { tries: 300 })) &&
        (await c.click('#garage .rbopen')) &&
        (await c.until(`!!document.querySelector('${SIGN}, ${RB} .lccard')`)) &&
        ((await c.click(SIGN)) || true) &&
        (await c.until(`!!document.querySelector('${RB} .lccard')`))
      ) {
        await take(`${at}_licence`, 'licence');
        await c.click(`${RB} .back`);
        await c.until(`!document.querySelector('${RB}')`);
      } else fail(`${at}_licence`, 'no licence page');
      await c.click('#garage .gback');
      await c.until(TITLE, { tries: 200 });
      // online: the room list, then a room of our own (left by the next page load)
      if (!(await c.viaMore('.mpgo'))) {
        fail(`${at}_mp`, 'no online door on the More page');
        continue;
      }
      if (
        !(await c.until(`!!(${MP}) && !!${MP}.querySelector('.mprooms .mpnone, .mprooms .mproom')`, { tries: 300 }))
      ) {
        fail(`${at}_mp_rooms`, 'the room list never came');
        continue;
      }
      await take(`${at}_mp_rooms`, 'mp_rooms');
      await c.click('.mpnew', MP);
      if (
        await c.until(`!!(${MP}) && !!${MP}.querySelector('.mplobby')`, {
          tries: 300,
          real: 20,
        })
      )
        await take(`${at}_mp_lobby`, 'mp_lobby');
      else fail(`${at}_mp_lobby`, 'the relay opened no room');
    }
} finally {
  await b.quit();
  await r.stop();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
writeFileSync(join(OUT, 'rare.json'), `${JSON.stringify(rows, null, 1)}\n`);
const bad = rows.filter(
  (x) => x.fail || x.out || x.squeezed || x.font < 11 || x.font === 99 || x.green > 1 || x.small || x.spill,
);
const sum = (k) => rows.reduce((s, x) => s + (x[k] ?? 0), 0);
console.log(
  `\n${rows.length} screens: out ${sum('out')}, squeezed ${sum('squeezed')}, font<11 ${rows.filter((x) => x.font < 11).length}, green>1 ${rows.filter((x) => x.green > 1).length}, <44 ${sum('small')}, grey ${sum('grey')}, words over an edge ${sum('spill')}`,
);
console.log(`${bad.length} bad screens${bad.length ? `: ${bad.map((x) => x.tag).join(' ')}` : ''}`);
