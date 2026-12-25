// P07: what the store says when a buy gave nothing, in all fifteen languages at the four page sizes. The build runs
// over a fake Bridge that sells, and the three ways are walked on one page: the last pack still not spent (busy),
// a purchase window that fails (no), a purchase our server does not confirm (held). A row is red when
//  - a line does not come, or is the same as another, or the store's page closed;
//  - it runs out of its box or off the page, or lies on the cash, a plate or a button;
//  - it is not in sight as the page opens (it is said once);
//  - a thing was given, or an `iap` step (entry, offer, start, fail) was not sent.
//
//   npm run build
//   node scripts/ui_audit/storeNote.mjs dist <outdir> [--lang de,zh] [--view 748x241] [--png]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Checks } from '../smoke/checks.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const LANGS = 'en,zh,de,fr,es,it,pt,pl,ru,ja,ko,vi,tr,th,id';
const OLD = JSON.parse(CURRENT);
const SAVE = JSON.stringify({ ...OLD, cash: 1234567, mon: { ...OLD.mon, packDue: true } });
const PAGE = '.overlay.subpage .store';
/** A platform that sells three things, holds one unspent pack, and never spends it. `__buy`: how its window ends. */
const BRIDGE = `(() => {
  const lang = new URLSearchParams(location.search).get('lang') || 'en';
  const no = () => Promise.reject(new Error('no'));
  const prices = { no_ads: '$2.99', starter_pack: '$4.99', cash_pack_small: '$0.99' };
  window.__sent = [];
  window.bridge = {
    initialize: () => Promise.resolve(), EVENT_NAME: {}, setGameLoadingProgress() {},
    platform: { id: 'playgama', language: lang, isAudioEnabled: true, on() {}, sendMessage: () => Promise.resolve() },
    analytics: { send: (n, d) => window.__sent.push({ n, ...d }) },
    advertisement: { on() {}, isRewardedSupported: false },
    storage: {
      get: (ks) => Promise.resolve(ks.map((k) => localStorage.getItem('bridge:' + k) ?? (k === 'save' ? localStorage.getItem('dummy-brawl-v1') : null))),
      set: (ks, vs) => (ks.forEach((k, i) => localStorage.setItem('bridge:' + k, vs[i])), Promise.resolve()),
      delete: () => Promise.resolve(),
    },
    payments: {
      isSupported: true,
      getCatalog: () => Promise.resolve(Object.entries(prices).map(([id, price]) => ({ id, price }))),
      getPurchases: () => Promise.resolve([{ id: 'cash_pack_small', orderId: 'o1' }]),
      consumePurchase: no,
      purchase: (id) => (window.__buy === 'paid' ? (refuse(), Promise.resolve({ id, orderId: 'o2', jwt: 'fake' })) : no()),
    },
  };
  // our server's part; put on late, over the shim (../smoke/shim.mjs), which answers all our addresses with nothing
  const refuse = () => {
    const under = window.fetch;
    window.fetch = (u, o) => (String(u).endsWith('/iap') ? Promise.resolve(new Response('{"v":"bad"}')) : under(u, o));
  };
})()`;

/** In the page: what is wrong with the line, in words. */
function check(page) {
  document.getAnimations().forEach((a) => {
    try {
      a.finish();
    } catch {}
  });
  const bad = [];
  const p = document.querySelector(`${page} > .paynote`);
  const r = p.getBoundingClientRect();
  const hit = (z) => r.left < z.right - 1 && z.left < r.right - 1 && r.top < z.bottom - 1 && z.top < r.bottom - 1;
  if (p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1) bad.push('words cut');
  if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) bad.push('out of sight');
  for (const e of document.querySelectorAll(`${page} > :not(.paynote), .overlay.subpage .back`))
    if (hit(e.getBoundingClientRect())) bad.push(`on .${e.className}`);
  for (const e of document.querySelectorAll(`${page} :is(.buy, .restore)`))
    if (e.disabled) bad.push('a button is still dead');
  return { bad, words: p.textContent, box: [r.left, r.top, r.width, r.height].map(Math.round).join(',') };
}

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? '' : (argv[i + 1] ?? '');
};
if (argv.length < 2 || argv[0].startsWith('--')) {
  console.error('usage: node scripts/ui_audit/storeNote.mjs <dist> <outdir> [--lang de,zh] [--view 748x241] [--png]');
  process.exit(2);
}
const OUT = resolve(argv[1]);
mkdirSync(OUT, { recursive: true });
const langs = (flag('lang') || LANGS).split(',');
const sizes = (flag('view') || VIEWS.map((v) => `${v.w}x${v.h}`).join(',')).split(',');
/** The three, in this order: what the window does, and what is bought. */
const WAYS = [
  ['busy', '', 'cash_pack_small'],
  ['no', '', 'no_ads'],
  ['held', 'paid', 'no_ads'],
];

const red = [];
let n = 0;
const b = new ShotBrowser(resolve(argv[0]), 1280, 720);
/** One page: the lines said on it, and what is wrong. */
async function screen(lang, view, tag) {
  const c = new Checks(b, '');
  b.dsf = view.dsf;
  await b.open(`lang=${lang}`, SAVE, view);
  if (!(await c.until(`!!document.querySelector('#titleinfo .storego')`, { n: 1, tries: 600, real: 20 })))
    return { bad: ['no store on the title'] };
  const goods = `!!document.querySelector('${PAGE} .buy')`;
  if (!((await c.press('store', '#titleinfo .storego')) && (await c.until(goods, { tries: 300 }))))
    return { bad: ['the store never opened'] };
  await b.evaluate('document.fonts.ready.then(() => true)');
  const bad = [];
  const said = [];
  for (const [way, how, id] of WAYS) {
    await b.evaluate(`window.__buy = '${how}'; document.querySelector('${PAGE} .buy[data-p="${id}"]').click()`);
    if (!(await c.until(`!!document.querySelector('${PAGE} > .paynote')`, { tries: 300 }))) {
      bad.push(`${way}: nothing said`);
      continue;
    }
    const m = await b.evaluate(`(${check})(${JSON.stringify(PAGE)})`);
    bad.push(...m.bad.map((x) => `${way}: ${x}`));
    if (said.includes(m.words)) bad.push(`${way}: the same words`);
    said.push(m.words);
    if (argv.includes('--png')) {
      const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
      writeFileSync(join(OUT, `${tag}_${way}.png`), Buffer.from(data, 'base64'));
    }
  }
  const steps = await b.evaluate(`window.__sent.filter((e) => e.n === 'iap').map((e) => e.step + (e.why ?? ''))`);
  for (const s of ['entry', 'offer', 'start', 'failbusy', 'failno', 'failbad'])
    if (!steps.includes(s)) bad.push(`no ${s} sent`);
  if (steps.includes('done')) bad.push('something was given');
  return { bad };
}
try {
  await b.start();
  await b.cdp('Page.addScriptToEvaluateOnNewDocument', { source: BRIDGE });
  for (const lang of langs)
    for (const view of VIEWS.filter((v) => sizes.includes(`${v.w}x${v.h}`))) {
      const tag = `${lang}_${view.w}x${view.h}`;
      n++;
      let timer;
      const late = new Promise((r) => {
        timer = setTimeout(r, 90_000, { bad: ['no end after 90 s'], stuck: true });
      });
      const work = screen(lang, view, tag);
      work.catch(() => {});
      const m = await Promise.race([work, late]);
      clearTimeout(timer);
      if (m.bad.length) red.push(tag);
      console.log(`${m.bad.length ? 'FAIL' : '  ok'}  ${tag.padEnd(14)} ${m.bad.join('; ')}`);
      if (m.stuck) break;
    }
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
console.log(`\n${n} pages, ${red.length} red${red.length ? `: ${red.join(' ')}` : ''}`);
process.exit(red.length || b.errors.length ? 1 : 0);
