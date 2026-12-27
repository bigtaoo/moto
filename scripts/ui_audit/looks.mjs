// Every look's name on its card (§3.3.254): a save that owns all of them, since the others say "???" or do not show.
// The garage's looks tab, and every page of the book that has cards, found and not found (`new`: a card then says
// where its look comes from); every card is read, scrolled to or not. A page is bad when
//  - `over`: words run out of their card, or are cut at its edge;
//  - `split`: a word is broken over two lines in its middle (not asked of the languages written without spaces);
//  - `font`: text under 11 px;
//  - `none`: there are fewer cards with a name than looks owned.
//
//   npm run build
//   node scripts/ui_audit/looks.mjs dist <outdir> [--lang de,zh] [--view 748x241]

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Checks, SHOWN, SUBPAGE } from '../smoke/checks.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

// how many there are: src/meta.ts LOOKS
const MANY = { paint: 129, hat: 29, back: 8 };
// what the book has a card for: it stops before the paints of the progress track and the hats of a level (src/book.ts)
const BOOK = { r: 9, ride: 12, w: 12, h: 15, t: 5, paint: 15, hat: 20, back: 8 };
// everything there is to meet on the road, by the names the tables give it
const ids = (file, re) => [
  ...new Set([...readFileSync(new URL(`../../src/${file}`, import.meta.url), 'utf8').matchAll(re)].map((m) => m[1])),
];
const seen = {
  r: [...ids('sim/config.ts', /\bname: '(\w+)'/g), 'boss', 'thug'],
  w: ['pan', 'bat', 'oil', ...ids('i18n/talk.en.ts', /^ {4}(\w+): \['/gm)],
  h: ids('i18n/late/en.late.ts', /\bhz_(\w+)/g),
  t: ids('i18n/en.ts', /\bmut_(\w+)/g),
};
const old = JSON.parse(CURRENT);
const owned = Object.fromEntries(
  Object.entries(MANY).map(([k, n]) => [k, { ...old[k], cur: 0, owned: [...Array(n).keys()] }]),
);
const SAVE = JSON.stringify({
  ...old,
  ...owned,
  garage: { ...old.garage, owned: [...Array(20).keys()] },
  col: { ...old.col, seen },
});
const TITLE = `${SHOWN('#title')} && !!document.querySelector('#title button.primary:not([disabled])') && !document.querySelector('.overlay.subpage') && !!document.querySelector('#titleinfo button')`;
const GARAGE = `${SHOWN('#garage')} && !!document.querySelector('#garage.showcase .gbody')`;

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/looks.mjs <dist> <outdir> [--lang de,zh] [--view 748x241]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
let n = 0;
let bad = 0;

/** Runs in the page (sent as source): the cards `sel` finds. */
function read(sel) {
  const cards = [...document.querySelectorAll(sel)];
  const spaced = !/^(zh|ja|ko|th)/.test(document.documentElement.lang);
  const over = [];
  const split = [];
  let font = 99;
  let named = 0;
  for (const card of cards) {
    const box = card.getBoundingClientRect();
    if (/\p{L}/u.test(card.querySelector('b')?.textContent ?? '')) named++;
    const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      if (!t.data.trim() || t.parentElement.closest('svg')) continue;
      font = Math.min(font, Number.parseFloat(getComputedStyle(t.parentElement).fontSize));
      const r = document.createRange();
      r.selectNodeContents(t);
      const cut = (() => {
        for (let e = t.parentElement; e !== card; e = e.parentElement) {
          const cs = getComputedStyle(e);
          if (cs.overflowX !== 'visible' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 3))
            return true;
        }
        return false;
      })();
      const w = r.getBoundingClientRect();
      if (cut || w.left < box.left + 1 || w.right > box.right - 1 || w.top < box.top - 1 || w.bottom > box.bottom + 1)
        over.push(t.data.trim());
      if (spaced)
        for (const m of t.data.matchAll(/[\p{L}\p{M}]{3,}/gu)) {
          const line = (i) => {
            r.setStart(t, i);
            r.setEnd(t, i + 1);
            return Math.round([...r.getClientRects()].at(-1)?.top ?? 0);
          };
          if (line(m.index) !== line(m.index + m[0].length - 1)) split.push(m[0]);
        }
    }
  }
  return { cards: cards.length, named, over: [...new Set(over)], split: [...new Set(split)], font };
}

async function take(tag, sel, least) {
  await c.beats(10);
  await b.evaluate('document.fonts.ready.then(() => true)');
  const p = await b.evaluate(`(${read})(${JSON.stringify(sel)})`);
  const wrong = p.over.length || p.split.length || p.font < 11 || p.named < least;
  n++;
  if (wrong) bad++;
  console.log(
    `${wrong ? 'BAD ' : 'ok  '} ${tag.padEnd(26)} ${p.named}/${least} named  font ${p.font}  over ${p.over.join(' | ')}  split ${p.split.join(' | ')}`,
  );
  await b.evaluate(
    `(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].at(${tag.endsWith('garage') ? 120 : -1}); e?.scrollIntoView({ block: 'center' }); })()`,
  );
  await c.beats(4);
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
}
async function page(tag, k, many) {
  await c.click(`.book .tabs button[data-p="${k}"]`);
  await c.until(`!!document.querySelector('.book .tabs button.on[data-p="${k}"]')`, { tries: 60 });
  await take(tag, '.book .bk', many);
}
function never(tag) {
  n++;
  bad++;
  console.log(`BAD  ${tag} never opened`);
}

try {
  await b.start();
  for (const lang of langs)
    for (const v of VIEWS.filter((q) => sizes.includes(`${q.w}x${q.h}`))) {
      b.dsf = v.dsf;
      const at = `${lang}_${v.w}x${v.h}`;
      await b.open(`lang=${lang}&fakeads`, SAVE, v);
      if (!(await c.until(TITLE, { n: 1, tries: 600, real: 20 }))) {
        never(at);
        continue;
      }
      if (
        (await c.press('book', '#titleinfo .achsgo')) &&
        (await c.until(`${SUBPAGE} && !!document.querySelector('.book .pg *')`))
      )
        for (const [k, many] of Object.entries(BOOK)) await page(`${at}_book_${k}`, k, many);
      else never(`${at}_book`);
      await c.closePage('book', TITLE);
      if (
        (await c.press('garage', '#titleinfo .garagego')) &&
        (await c.until(GARAGE, { tries: 300 })) &&
        (await c.click('#garage button.tab[data-tab=looks]')) &&
        (await c.until(`document.querySelectorAll('#garage .paints .paint').length > 100`, { tries: 300 }))
      )
        await take(`${at}_garage`, '#garage .paints .paint', MANY.paint + MANY.hat + MANY.back);
      else never(`${at}_garage`);
      await b.open(`lang=${lang}&fakeads`, CURRENT, v);
      if (
        (await c.until(TITLE, { n: 1, tries: 600, real: 20 })) &&
        (await c.press('book', '#titleinfo .achsgo')) &&
        (await c.until(`${SUBPAGE} && !!document.querySelector('.book .pg *')`))
      )
        for (const k of ['ride', 'paint', 'hat', 'back']) await page(`${at}_new_${k}`, k, 0);
      else never(`${at}_new`);
    }
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${n} screens, ${bad} bad`);
process.exitCode = bad || b.errors.length ? 1 : 0;
