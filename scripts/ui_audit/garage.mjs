// The garage's and the store's own ruler (U06, §3.3.157). measure.mjs walks every screen in two languages;
// this reads the four garage tabs and the store in all fifteen, at the four page sizes, on the audit's
// returning player (every tab open, $9,000 in hand), and asks what the U06 card asks:
//  - `rows` (the upgrades tab): upgrade rows that show whole on the first screen, unscrolled, with their
//    price button whole inside the page and every box that clips it -- at 748x241 two or more;
//  - `small`: price buttons (an upgrade's, the tune-up's and the repair's, a ride, a look, a weapon, a pit
//    row, a deal, an ad's, the store's) whose short side is under 44 px -- none at any size;
//  - `cut` / `lines`: price labels cut short, and the most lines one runs to;
//  - the store's card width against the page's, which in short landscape should be the page's, like the others.
// With --words (scripts/ui_audit/garageWords.ts) every label is tried with the longest words its kind can
// hold in that language as well -- a later season's prices, the longest "unlocks at" -- and a row keeps the
// worst it saw. With --png it saves a picture of each screen.
//
//   npm run build
//   npx tsx scripts/ui_audit/garageWords.ts > words.json
//   node scripts/ui_audit/garage.mjs dist <outdir> [--lang de,zh] [--view 748x241] [--png] [--words words.json]

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, SHOWN, SUBPAGE } from '../smoke/checks.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { probe } from './probe.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const LANGS = 'en,zh,de,fr,es,it,pt,pl,ru,ja,ko,vi,tr,th,id';
const MAIN = JSON.stringify({
  ...JSON.parse(CURRENT),
  cup: { race: 1, pts: [8, 10, 6, 5, 4, 3, 2, 1] },
});
const TITLE = `${SHOWN('#title')} && !!document.querySelector('#title button.primary:not([disabled])') && !document.querySelector('.overlay.subpage') && !!document.querySelector('#titleinfo button')`;
const GARAGE = `${SHOWN('#garage')} && !!document.querySelector('#garage.showcase .gbody')`;
const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;
const TABS = ['up', 'rides', 'looks', 'pit'];

/** Runs in the page (sent as source): the numbers above for the screen on top, with `words` tried in. */
function measure(words, upTab) {
  const W = innerWidth;
  const H = innerHeight;
  const PRICE =
    '#garage .gbody :is(.up button, button.ride, button.paint, button.carry, .adline button), .store .item button, .store .restore';
  // where each kind of words goes: the button itself, or the label line on a card
  const PUT = {
    up: '#garage .up button[data-k]',
    tune: '#garage .up button.tune',
    fix: '#garage .up button.fix',
    ride: '#garage button.ride > i',
    wear: '#garage :is(button.paint, button.carry) > i',
    pit: '#garage :is(button[data-pit], button[data-deal])',
    store: '.store .item button',
  };
  const shows = (el) => el.getClientRects().length > 0 && el.checkVisibility({ opacityProperty: true });
  const view = (el) => {
    let v = { left: 0, top: 0, right: W, bottom: H };
    for (let e = el.parentElement; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const c = e.getBoundingClientRect();
      v = {
        left: Math.max(v.left, c.left),
        top: Math.max(v.top, c.top),
        right: Math.min(v.right, c.right),
        bottom: Math.min(v.bottom, c.bottom),
      };
    }
    return v;
  };
  const whole = (el) => {
    const r = el.getBoundingClientRect();
    const v = view(el);
    return r.top >= v.top - 1 && r.left >= v.left - 1 && r.bottom <= v.bottom + 1 && r.right <= v.right + 1;
  };
  const label = (b) => (b.matches('.ride, .paint, .carry') ? (b.querySelector(':scope > i') ?? b) : b);
  const lines = (el) => {
    const rg = document.createRange();
    rg.selectNodeContents(el);
    const tops = [];
    for (const r of rg.getClientRects())
      if (r.width > 0 && !tops.some((t) => Math.abs(t - r.top) < r.height / 2)) tops.push(r.top);
    return tops.length;
  };
  for (const e of document.querySelectorAll('#garage *, .store, .store *, .overlay .card')) e.scrollTop = 0;
  const read = () => {
    const ps = [...document.querySelectorAll(PRICE)].filter(shows);
    const small = ps.filter((b) => {
      const r = b.getBoundingClientRect();
      return Math.min(r.width, r.height) < 44;
    });
    const cut = ps.map(label).filter((l) => l.scrollWidth > l.clientWidth + 1);
    const rows = !upTab
      ? null
      : [...document.querySelectorAll('#garage .ups:not(.pits) > .up')].filter((row) => {
          const k = row.querySelector('button[data-k]');
          return k && shows(row) && whole(row) && whole(k);
        }).length;
    const minSide = ps.length ? Math.round(Math.min(...ps.map((b) => Math.min(b.offsetWidth, b.offsetHeight)))) : null;
    return {
      prices: ps.length,
      small: small.length,
      smallEx: small[0]
        ? `${small[0].className || small[0].tagName} ${small[0].offsetWidth}x${small[0].offsetHeight}`
        : '',
      minSide,
      cut: cut.length,
      cutEx: cut[0]?.textContent.trim().slice(0, 40) ?? '',
      lines: Math.max(0, ...ps.map((b) => lines(label(b)))),
      rows,
    };
  };
  const now = read();
  const worst = { ...now, with: '' };
  for (const [kind, sel] of Object.entries(PUT)) {
    const els = [...document.querySelectorAll(sel)].filter(shows);
    if (!els.length || !words?.[kind]) continue;
    const was = els.map((e) => e.innerHTML);
    for (const w of words[kind]) {
      for (const e of els) e.textContent = w;
      const m = read();
      if (m.small > worst.small) Object.assign(worst, { small: m.small, smallEx: m.smallEx, with: w });
      if (m.cut > worst.cut) Object.assign(worst, { cut: m.cut, cutEx: m.cutEx, with: w });
      if (m.lines > worst.lines) Object.assign(worst, { lines: m.lines, with: w });
      if (m.rows !== null && m.rows < worst.rows) Object.assign(worst, { rows: m.rows, with: w });
      if (m.minSide !== null && m.minSide < worst.minSide) worst.minSide = m.minSide;
    }
    els.forEach((e, i) => {
      e.innerHTML = was[i];
    });
  }
  const card = document.querySelector('.overlay.subpage .card') ?? document.querySelector('#garage .card');
  return {
    now,
    worst,
    cardW: card ? Math.round(card.getBoundingClientRect().width) : 0,
    pageW: W,
  };
}

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? '' : (argv[i + 1] ?? '');
};
if (argv.length < 2 || argv[0].startsWith('--')) {
  console.error(
    'usage: node scripts/ui_audit/garage.mjs <dist> <outdir> [--lang de,zh] [--view 748x241] [--png] [--words w.json]',
  );
  process.exit(2);
}
const OUT = resolve(argv[1]);
mkdirSync(OUT, { recursive: true });
const langs = (flag('lang') || LANGS).split(',');
const sizes = (flag('view') || VIEWS.map((v) => `${v.w}x${v.h}`).join(',')).split(',');
const png = argv.includes('--png');
const words = flag('words') ? JSON.parse(readFileSync(flag('words'), 'utf8')) : {};

const b = new ShotBrowser(resolve(argv[0]), 1280, 720);
const c = new Checks(b, '');
const rows = [];
const shot = async (tag) => {
  if (!png) return;
  const { data } = await b.cdp('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
  });
  writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
};
const settle = async () => {
  await c.beats(20);
  await b.evaluate(REST);
};
const take = async (tag, screen, lang, upTab) => {
  const m = await b.evaluate(`(${measure})(${JSON.stringify(words[lang] ?? null)}, ${upTab})`);
  const p = await b.evaluate(`(${probe})()`);
  const row = {
    tag,
    screen,
    ...m,
    font: p.font?.px,
    allSmall: p.small,
    unnamed: p.unnamed,
    scroll: p.scroll,
    spill: p.spill,
    spillEx: p.spillEx,
  };
  rows.push(row);
  await shot(tag);
  const w = m.worst;
  console.log(
    `${tag.padEnd(30)} prices ${String(m.now.prices).padStart(2)}  min ${w.minSide ?? '-'}  <44 ${m.now.small}/${w.small}${w.smallEx ? ` (${w.smallEx})` : ''}  cut ${m.now.cut}/${w.cut}${w.cutEx ? ` "${w.cutEx}"` : ''}  lines ${m.now.lines}/${w.lines}${m.now.rows !== null ? `  rows ${m.now.rows}/${w.rows}` : ''}${screen === 'store' ? `  card ${m.cardW}/${m.pageW}` : ''}  font ${p.font?.px}${w.with ? `  worst with "${w.with}"` : ''}${p.spill ? `  spill: ${p.spillEx.join(' | ')}` : ''}`,
  );
};

try {
  await b.start();
  for (const lang of langs)
    for (const view of VIEWS.filter((v) => sizes.includes(`${v.w}x${v.h}`))) {
      b.dsf = view.dsf;
      const at = `${lang}_${view.w}x${view.h}`;
      await b.open(`lang=${lang}&fakeads`, MAIN, view);
      if (!(await c.until(TITLE, { n: 1, tries: 600, real: 20 }))) {
        console.log(`FAIL  ${at}: the title never came`);
        rows.push({ tag: at, fail: true });
        continue;
      }
      await b.evaluate('document.fonts.ready.then(() => true)');
      await sleep(200);
      if (!((await c.press('garage', '#titleinfo .garagego')) && (await c.until(GARAGE, { tries: 300 })))) {
        console.log(`FAIL  ${at}: the garage never opened`);
        rows.push({ tag: `${at}_garage`, fail: true });
        continue;
      }
      for (const tab of TABS) {
        const on = `!!document.querySelector('#garage button.tab.on[data-tab=${tab}]')`;
        if (!((await c.click(`#garage button.tab[data-tab=${tab}]`)) && (await c.until(on, { tries: 60 })))) {
          console.log(`FAIL  ${at}_${tab}: no such tab`);
          rows.push({ tag: `${at}_${tab}`, fail: true });
          continue;
        }
        await settle();
        await take(`${at}_${tab}`, tab, lang, tab === 'up');
      }
      await c.click('#garage .gback');
      await c.until(TITLE, { tries: 200 });
      const store = `${SUBPAGE} && !!document.querySelector('.overlay.subpage .store .buy')`;
      if (!((await c.press('store', '#titleinfo .storego')) && (await c.until(store, { tries: 300 })))) {
        console.log(`FAIL  ${at}_store: the store never opened`);
        rows.push({ tag: `${at}_store`, fail: true });
        continue;
      }
      await settle();
      await take(`${at}_store`, 'store', lang, false);
    }
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
writeFileSync(join(OUT, 'garage.json'), `${JSON.stringify(rows, null, 1)}\n`);
const short = (r) => r.tag.includes('748x241');
const bad = rows.filter(
  (r) =>
    r.fail ||
    r.worst.small ||
    r.worst.cut ||
    r.spill ||
    (r.screen === 'up' && short(r) && r.worst.rows < 2) ||
    (r.screen === 'store' && short(r) && r.cardW < 0.8 * r.pageW),
);
console.log(
  `\n${rows.length} screens, ${bad.length} with a price button under 44 px or words cut or over an edge, fewer than two whole`,
);
console.log(
  `upgrade rows at 748x241, or a narrow store there${bad.length ? `: ${bad.map((r) => r.tag).join(' ')}` : ''}`,
);
