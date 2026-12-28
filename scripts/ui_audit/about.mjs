// P11, P10: the About page and what hangs off it (the licence texts, "Your data", the privacy policy and the terms),
// in every language and page size: a screen is bad when something on it runs out of its box, is cut short or is not
// there. Then once through both delete buttons on the data page: what is asked of the collector (which is not
// reached from here) and what is left of the save after the page has started over (with `en` among the languages).
//
//   node scripts/ui_audit/about.mjs <dist> <outdir> [--lang de,zh] [--view 390x844,1280x720] [--fill]
//
// --fill builds <dist> first, with a stand-in name and address and copies of legal/*.md marked final, so that the
// two legal pages are there to look at. Such a build is for looking at only: never put it online.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Checks, PAGE, SHOWN } from '../smoke/checks.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { auditArgs } from './flow.mjs';
import { ShotBrowser } from './session.mjs';

const ALL = 'en,zh,de,fr,es,it,pt,pl,ru,ja,ko,vi,tr,th,id';
const VIEWS = '390x844,748x341,1280x720';
const args = auditArgs(process.argv.slice(2), 'usage: node scripts/ui_audit/about.mjs <dist> <outdir> [--fill]');
const { flag } = args;
const [langs, sizes] = [(flag('lang') || ALL).split(','), (flag('view') || VIEWS).split(',')];
const DIST = resolve(args.dist);
const OUT = resolve(args.out);
mkdirSync(OUT, { recursive: true });

async function fill() {
  const [{ build, loadConfigFromFile }, { legalPages }] = await Promise.all([
    import('vite'),
    import('../legalPages.ts'),
  ]);
  const texts = join(OUT, 'texts');
  mkdirSync(texts, { recursive: true });
  for (const f of readdirSync('legal').filter((x) => x.endsWith('.md')))
    writeFileSync(
      join(texts, f),
      readFileSync(join('legal', f), 'utf8')
        .replace('status: draft', 'status: final')
        .replace(/^updated: .*$/m, 'updated: 2000-01-01')
        .replace(/\[\[|\]\]/g, ''),
    );
  const told = {
    LEGAL_NAME: 'Stand-in Name',
    LEGAL_EMAIL: 'a.rather.long.stand-in.address@mail.example.com',
    LEGAL_ADDRESS: '1 Example Street|12345 Exampletown|Nowhere',
  };
  const { config } = await loadConfigFromFile({ command: 'build', mode: 'production' });
  const plugins = config.plugins.flat().map((p) => (p?.name === 'legal-pages' ? legalPages(texts, told) : p));
  const out = { ...config.build, outDir: DIST, emptyOutDir: true };
  await build({ ...config, configFile: false, logLevel: 'warn', plugins, build: out });
}
if (process.argv.includes('--fill')) await fill();

const SAVE = JSON.stringify({ ...JSON.parse(CURRENT), races: 80, cash: 4321, uid: 'abcdefgh12345678' });
const TITLE = `${SHOWN('#title')} && !!document.querySelector('#title button.primary:not([disabled])')`;
const LAST = `[...document.querySelectorAll('.overlay.subpage')].at(-1)`;
const b = new ShotBrowser(DIST, 1280, 720);
const c = new Checks(b, '');
let bad = 0;
let n = 0;
const line = (ok, tag, more) => {
  n++;
  if (!ok) bad++;
  if (!ok || more) console.log(`${ok ? 'ok  ' : 'BAD '} ${tag} ${more ? JSON.stringify(more) : ''}`);
};

/** What is wrong with the last page: anything wider than its box or outside the screen, a button with cut words. */
const WRONG = `(() => {
  const page = ${LAST};
  if (!page?.querySelector('.about, .ablegal, .abtext')) return ['not there'];
  const card = page.querySelector('.card').getBoundingClientRect();
  const wrong = [];
  if (card.left < 0 || card.right > innerWidth + 0.5 || card.top < -0.5 || card.bottom > innerHeight + 0.5) wrong.push('the card is off the screen: ' + [card.left, card.top, card.right, card.bottom].map((v) => v.toFixed(1)));
  for (const e of page.querySelectorAll('.card, .card *')) {
    if (e.closest('svg')) continue;
    const q = e.getBoundingClientRect();
    if (!q.width) continue;
    const who = e.tagName.toLowerCase() + '.' + e.className + ' ' + e.textContent.trim().slice(0, 40);
    if (q.right > card.right + 0.5 || q.left < card.left - 0.5) wrong.push('out: ' + who);
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') wrong.push('wide: ' + who);
    if (e.matches('button') && e.scrollHeight > e.clientHeight + 1) wrong.push('tall: ' + who);
  }
  // §3.3.263: a font shorthand that is not legal is dropped whole, and nobody sees it
  const texts = page.querySelector('.abtext');
  if (texts) {
    const { fontWeight, fontSize, lineHeight } = getComputedStyle(texts);
    const is = [fontWeight, fontSize, lineHeight].join(' ');
    if (is !== '500 12px 17.4px') wrong.push('the texts are set in ' + is);
  }
  return wrong;
})()`;

async function shoot(tag) {
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
}

async function look(tag) {
  await c.beats(4);
  await b.evaluate(`document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`);
  const wrong = await b.evaluate(WRONG);
  await shoot(tag);
  line(!wrong.length, tag, wrong.length ? wrong.slice(0, 4) : null);
}

async function start(lang, view) {
  b.dsf = view.dsf;
  await b.open(`lang=${lang}&fakeads`, SAVE, view);
  if (!(await c.until(TITLE, { n: 1, tries: 600, real: 20 }))) return false;
  await b.evaluate('document.fonts.ready.then(() => true)');
  return about();
}
const about = async () =>
  (await c.click('#titleinfo .optsgo')) &&
  (await c.until(`!!document.querySelector('#paused [data-a="more"]')`)) &&
  (await c.click('#paused [data-a="more"]')) &&
  (await c.until(`!!document.querySelector('#paused [data-m="about"]')`)) &&
  (await c.click('#paused [data-m="about"]')) &&
  (await c.until(`!!(${PAGE})?.querySelector('.about')`));

const SHOWS = { texts: '.abtext', data: '[data-id]', privacy: '.ablegal > *', terms: '.ablegal > *' };
async function one(lang, size) {
  const [w, h] = size.split('x').map(Number);
  const tag = `${lang}_${size}`;
  if (!(await start(lang, { w, h, dsf: 1, mobile: w < 1000 }))) return line(false, `${tag} no About page`);
  await look(`${tag}_about`);
  for (const [go, sel] of Object.entries(SHOWS)) {
    if (!(await b.evaluate(`!!${LAST}.querySelector('[data-go="${go}"]')`))) {
      if (go === 'texts' || go === 'data') line(false, `${tag} no way to ${go}`);
      continue;
    }
    await c.click(`[data-go="${go}"]`, LAST);
    await c.until(`!!${LAST}.querySelector('${sel}')`);
    await look(`${tag}_${go}`);
    await c.click('.back', LAST);
    await c.until(`!!${LAST}?.querySelector('[data-go="texts"]')`);
  }
}

/** Both buttons, each on its second tap. */
async function press() {
  if (!(await start('en', { w: 390, h: 844, dsf: 1, mobile: true }))) return line(false, 'press: no About page');
  await c.click('[data-go="data"]', LAST);
  await c.until(`!!${LAST}.querySelector('[data-id]')`);
  const id = () => b.evaluate(`${LAST}.querySelector('[data-id]').textContent`);
  const twice = async (go) => {
    await c.click(`[data-go="${go}"]`, LAST);
    await c.beats(40);
    await look(`press_${go}_sure`);
    await c.click(`[data-go="${go}"]`, LAST);
  };
  if (await b.evaluate(`!!${LAST}.querySelector('[data-go="records"]')`)) {
    const was = await id();
    await b.evaluate(`{ window.__asked = []; const f = window.fetch; window.fetch = (u, o) =>
      String(u).endsWith('/forget') ? (__asked.push([u, o.body]), Promise.resolve(new Response('taken', { status: 202 }))) : f(u, o); }`);
    await twice('records');
    await c.until(`${LAST}.querySelector('[data-id]').textContent !== ${JSON.stringify(was)}`);
    const asked = await b.evaluate('__asked');
    line(
      asked.length === 1 && asked[0][1] === JSON.stringify({ uid: was }) && (await id()) !== was,
      'press: records',
      asked,
    );
  }
  await b.evaluate('window.__before = true');
  await twice('clear');
  // the page loads itself again once everything is written: not before is there anything to look at
  await c.until(`!window.__before && !!localStorage.getItem('dummy-brawl-v1')`, { n: 1, tries: 600, real: 20 });
  await c.until('false', { n: 4, tries: 100, real: 30 }); // the new page starts up
  await shoot('press_after');
  // from the store itself: a player's build has no `__game`
  const left = await b.evaluate(
    `(() => { const s = JSON.parse(localStorage.getItem('dummy-brawl-v1')); return { cash: s.cash, races: s.races, uid: s.uid, keys: Object.keys(localStorage) }; })()`,
  );
  line(left.cash !== 4321 && left.races === 0 && left.uid !== 'abcdefgh12345678', 'press: clear', left);
}

try {
  await b.start();
  if (langs.includes('en')) await press();
  for (const lang of langs) for (const s of sizes) await one(lang, s);
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${n} screens and checks, ${bad} bad`);
process.exitCode = bad || b.errors.length ? 1 : 0;
