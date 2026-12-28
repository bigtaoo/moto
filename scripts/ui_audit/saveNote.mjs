// X01: the note that says the save is not being kept, and its sign in the title's corner, in all fifteen languages at
// the four page sizes, on the title and (one language, or --results for all) on the results. No other audit
// script shows it: it takes storage that refuses the save. A row is red when
//  - the note is not whole on the page, one of its buttons is under 44 px, or its words run out of their box;
//  - on the title, it lies on the main button, or the corner with the sign in it runs off the page or into the note;
//  - on the results, it lies on the main button;
//  - it never came, or the screen did not end in two minutes.
// --away (§3.3.263): instead, the notice of a page whose game is open in another tab (src/app/onePage.ts), at those sizes
// and three more phones': its card whole on the page with nothing to scroll, its words at 11 px or more and in their
// box, its button 44 px high and on top. The pen is taken from the page the way a tab that gets no answer takes it.
//
//   npm run build
//   node scripts/ui_audit/saveNote.mjs dist <outdir> [--lang de,zh] [--view 748x241] [--png] [--results | --away]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Checks, SHOWN } from '../smoke/checks.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const LANGS = 'en,zh,de,fr,es,it,pt,pl,ru,ja,ko,vi,tr,th,id';
/** The longest the corner gets: a long streak and a fortune beside the sign. */
const RICH = JSON.stringify({ ...JSON.parse(CURRENT), cash: 1234567 });
const TITLE = `${SHOWN('#title')} && !!document.querySelector('#titleinfo .optsgo') && !!document.querySelector('.savenote.on') && !!document.querySelector('.savemark')`;
const RESULTS = `${SHOWN('#results')} && !!document.querySelector('.savenote.on')`;
/** The bot's page refuses from its race on: a note that stood on a slow boot's title for its four seconds counts as
 *  read, and would not come back on the results. */
const REFUSE = `(() => { if (location.search.includes('away')) return; const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) {
  if (window.__full && k.startsWith('dummy-brawl-v1')) throw new Error('full'); return set.call(this, k, v); };
  const bot = location.search.includes('bot');
  const t = setInterval(() => { if (bot ? window.__game?.state === 'race' : document.body) { window.__full = true; clearInterval(t); } }, 1);
})()`;

/** What the notice is read at besides VIEWS: a short phone on its side, a very small one, a narrow one upright. */
const PHONES = [
  [640, 360],
  [568, 320],
  [320, 568],
].map(([w, h]) => ({ w, h, dsf: 2, mobile: true }));
const AWAY = 'body > .overlay.blocker';
const STEAL = `void navigator.locks.request('dummy-brawl-save', { steal: true }, () => new Promise(() => {}))`;

/** In the page: what is wrong with the notice that the game is open in another tab. */
function checkAway(sel) {
  document.getAnimations().forEach((a) => {
    try {
      a.finish();
    } catch {}
  });
  const [over, card, p, button] = ['', ' .card', ' p', ' button'].map((s) => document.querySelector(sel + s));
  const [n, w, r] = [card, p, button].map((e) => e.getBoundingClientRect());
  const bad = [];
  if (n.left < 0 || n.top < 0 || n.right > innerWidth || n.bottom > innerHeight) bad.push('card off the page');
  for (const e of [over, card]) if (e.scrollHeight > e.clientHeight + 1) bad.push(`${e.className} scrolls`);
  for (const e of [p, button]) if (e.scrollWidth > e.clientWidth + 1) bad.push(`${e.tagName} words cut`);
  if (w.left < n.left || w.right > n.right || w.bottom > r.top + 1) bad.push('words out of the card');
  if (Math.min(r.width, r.height) < 43.5) bad.push(`button ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
  if (!button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) bad.push('button covered');
  const px = Number.parseFloat(getComputedStyle(p).fontSize);
  if (px < 11) bad.push(`${px} px`);
  return {
    bad,
    text: `card ${[n.left, n.top, n.width, n.height].map(Math.round)}  button ${r.width.toFixed(0)}x${r.height.toFixed(0)}  "${p.textContent}"`,
  };
}

/** In the page: what is wrong with the note, in words. */
function check(main) {
  document.getAnimations().forEach((a) => {
    try {
      a.finish();
    } catch {}
  });
  const bad = [];
  const box = (s) => document.querySelector(s)?.getBoundingClientRect();
  const hit = (a, z) =>
    !!a && !!z && a.left < z.right - 1 && z.left < a.right - 1 && a.top < z.bottom - 1 && z.top < a.bottom - 1;
  const inside = (r) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  const n = box('.savenote');
  if (!inside(n)) bad.push('note off the page');
  for (const e of document.querySelectorAll('.savenote button, .savemark')) {
    const r = e.getBoundingClientRect();
    if (!r.width && !main.startsWith('#title')) continue; // the title's sign, under the results
    if (Math.min(r.width, r.height) < 43.5) bad.push(`${e.className} ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
    if (e.scrollWidth > e.clientWidth + 1) bad.push(`${e.className} words cut`);
    if (!e.textContent.trim() && !e.getAttribute('aria-label')) bad.push(`${e.className} unnamed`);
  }
  const p = document.querySelector('.savenote p');
  if (p.scrollWidth > p.clientWidth + 1) bad.push('words cut');
  if (hit(n, box(main))) bad.push('on the main button');
  if (main.startsWith('#title')) {
    const parts = [...document.querySelectorAll('#titleinfo .corner > *')].map((e) => e.getBoundingClientRect());
    if (!parts.every(inside)) bad.push('corner off the page');
    if (parts.some((r) => hit(r, n))) bad.push('on the corner');
    if (parts.some((r, i) => parts.some((z, j) => j > i && hit(r, z)))) bad.push('corner piled up');
    const m = box('.savemark');
    for (const s of ['#title .logo', '#title .primary', '#titleinfo .plates'])
      if (hit(m, box(s))) bad.push(`sign on ${s}`);
  }
  const lines = Math.round(p.getBoundingClientRect().height / (Number.parseFloat(getComputedStyle(p).fontSize) * 1.3));
  return { bad, lines, note: [n.left, n.top, n.width, n.height].map(Math.round), logo: hit(n, box('#title .logo')) };
}

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? '' : (argv[i + 1] ?? '');
};
if (argv.length < 2 || argv[0].startsWith('--')) {
  console.error(
    'usage: node scripts/ui_audit/saveNote.mjs <dist> <outdir> [--lang de,zh] [--view 748x241] [--png] [--results | --away]',
  );
  process.exit(2);
}
const OUT = resolve(argv[1]);
mkdirSync(OUT, { recursive: true });
const langs = (flag('lang') || LANGS).split(',');
const away = argv.includes('--away');
const views = away ? [...VIEWS, ...PHONES] : VIEWS;
const sizes = (flag('view') || views.map((v) => `${v.w}x${v.h}`).join(',')).split(',');
const png = argv.includes('--png');

/** Real time one screen may take. With the page at a sixth of its speed one took about 15 s; a question whose answer Chrome
 *  loses while the page changes would be waited for without end. */
const SCREEN_MS = 120_000;
const errors = new Set();
const red = [];
let n = 0;
let b = null;

async function browser() {
  b = new ShotBrowser(resolve(argv[0]), 1280, 720);
  await b.start();
  await b.cdp('Page.addScriptToEvaluateOnNewDocument', { source: REFUSE });
}
async function close() {
  for (const e of b?.errors ?? []) errors.add(e);
  await b?.quit();
  b = null;
}

async function picture(b, tag) {
  if (!png) return;
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
}

/** The notice of a page whose game is open elsewhere. */
async function awayScreen(b, lang, view, tag) {
  b.dsf = view.dsf;
  await b.open(`lang=${lang}&fakeads&away`, RICH, view);
  const c = new Checks(b, '');
  const title = `${SHOWN('#title')} && !!document.querySelector('#titleinfo .optsgo')`;
  if (!(await c.until(title, { n: 1, tries: 600, real: 20 }))) return { bad: ['no title'] };
  await b.evaluate(STEAL);
  if (!(await c.until(`!!document.querySelector('${AWAY} p')?.textContent`, { n: 1, tries: 200, real: 20 })))
    return { bad: ['the notice never came'] };
  await b.evaluate('document.fonts.ready.then(() => true)');
  const m = await b.evaluate(`(${checkAway})('${AWAY}')`);
  await picture(b, tag);
  return m;
}

/** One screen: what is wrong with it, and the line to print. */
async function screen(b, lang, view, kind, tag) {
  b.dsf = view.dsf;
  // the title: the boot's own first write is the one refused; the results: the bot's race's
  await b.open(kind === 'title' ? `lang=${lang}&fakeads` : `bot&lang=${lang}&len=500`, RICH, view);
  const [ready, how, main] =
    kind === 'title'
      ? [TITLE, { n: 1, tries: 600, real: 20 }, '#title .primary']
      : [RESULTS, { n: 60, tries: 900, real: 5 }, '#results .again'];
  if (!(await new Checks(b, '').until(ready, how))) return { bad: ['the note never came'] };
  await b.evaluate('document.fonts.ready.then(() => true)');
  const m = await b.evaluate(`(${check})(${JSON.stringify(main)})`);
  await picture(b, tag);
  return { ...m, text: `note ${m.note.join(',')}  lines ${m.lines}${m.logo ? '  over the logo' : ''}` };
}

try {
  for (const lang of langs)
    for (const view of views.filter((v) => sizes.includes(`${v.w}x${v.h}`)))
      for (const kind of away
        ? ['away']
        : argv.includes('--results') || lang === langs[0]
          ? ['title', 'results']
          : ['title']) {
        const tag = `${lang}_${view.w}x${view.h}_${kind}`;
        n++;
        if (!b) await browser();
        let timer;
        const late = new Promise((r) => {
          timer = setTimeout(r, SCREEN_MS, { bad: [`no end after ${SCREEN_MS / 1000} s`], stuck: true });
        });
        const work = away ? awayScreen(b, lang, view, tag) : screen(b, lang, view, kind, tag);
        work.catch(() => {}); // given up on, its browser is closed under it
        const m = await Promise.race([work, late]);
        clearTimeout(timer);
        if (m.bad.length) red.push(tag);
        console.log(`${m.bad.length ? 'FAIL' : '  ok'}  ${tag.padEnd(24)} ${m.text ?? ''}  ${m.bad.join('; ')}`);
        if (m.stuck) await close(); // the next screen gets a browser of its own
      }
} finally {
  await close();
}
for (const e of errors) console.log(`PAGE ERROR ${e}`);
console.log(`\n${n} screens, ${red.length} red${red.length ? `: ${red.join(' ')}` : ''}`);
process.exit(red.length || errors.size ? 1 : 0);
