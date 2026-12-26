// The title card's own ruler (U05, §3.3.153). measure.mjs walks 30 screens in two languages; this reads the
// one the title card is judged on in all fifteen, at the four page sizes, for two players:
//  - `veteran`: a returning player's card (the save the audit rides, with no bot: the boot shows the card);
//  - `new`: a new player's first open -- the card index.html paints from the first byte, with only Race on it,
//    probed as soon as the boot has put the words in (the boot then starts their first race itself).
// Each row is scripts/ui_audit/probe.mjs's numbers: the main button on the first screen, its sub-line's lines,
// buttons with no name, whether the card scrolls. With --png it saves a picture of each.
//
//   npm run build
//   node scripts/ui_audit/title.mjs dist <outdir> [--lang de,zh] [--view 748x241] [--png] [--subs subs.json]
//
// --subs: a JSON map of language -> sub-lines to try in the veteran's button as well (the longest the game
// can write: every division and season, endless +99); a row then also says which of them would be cut.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, SHOWN } from '../smoke/checks.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { probe } from './probe.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

const LANGS = 'en,zh,de,fr,es,it,pt,pl,ru,ja,ko,vi,tr,th,id';
const MAIN = JSON.stringify({ ...JSON.parse(CURRENT), cup: { race: 1, pts: [8, 10, 6, 5, 4, 3, 2, 1] } });
/** The card with the boot's words in it; for the veteran also its button armed and nothing over it. */
const WORDS = `${SHOWN('#title')} && !!document.querySelector('#title button.primary')?.textContent.trim()`;
const READY = `${WORDS} && !!document.querySelector('#title button.primary:not([disabled])') && !document.querySelector('.overlay.subpage')
  && !!document.querySelector('#titleinfo button')`;
/** CSS motion runs on the real clock: put every sign where it comes to rest. */
const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? '' : (argv[i + 1] ?? '');
};
if (argv.length < 2 || argv[0].startsWith('--')) {
  console.error('usage: node scripts/ui_audit/title.mjs <dist> <outdir> [--lang de,zh] [--view 748x241] [--png]');
  process.exit(2);
}
const OUT = resolve(argv[1]);
mkdirSync(OUT, { recursive: true });
const langs = (flag('lang') || LANGS).split(',');
const sizes = (flag('view') || VIEWS.map((v) => `${v.w}x${v.h}`).join(',')).split(',');
const png = argv.includes('--png');
const subs = flag('subs') ? JSON.parse(readFileSync(flag('subs'), 'utf8')) : {};

const b = new ShotBrowser(resolve(argv[0]), 1280, 720);
const c = new Checks(b, '');
const rows = [];
try {
  await b.start();
  for (const lang of langs)
    for (const view of VIEWS.filter((v) => sizes.includes(`${v.w}x${v.h}`))) {
      b.dsf = view.dsf;
      for (const [kind, save, ready] of [
        ['veteran', MAIN, READY],
        ['new', null, WORDS],
      ]) {
        const tag = `${lang}_${view.w}x${view.h}_${kind}`;
        await b.open(`lang=${lang}&fakeads`, save, view);
        if (!(await c.until(ready, { n: 1, tries: 600, real: 20 }))) {
          console.log(`FAIL  ${tag}: the card never came`);
          rows.push({ tag, fail: true });
          continue;
        }
        if (kind === 'veteran') {
          await b.evaluate('document.fonts.ready.then(() => true)');
          await sleep(300);
        }
        await b.evaluate(REST);
        const m = await b.evaluate(`(${probe})()`);
        if (kind === 'veteran' && subs[lang])
          m.worstCut = await b.evaluate(`(() => {
            const el = document.getElementById('best'), was = el.textContent, cut = [];
            for (const s of ${JSON.stringify(subs[lang])}) { el.textContent = s; if (el.scrollWidth > el.clientWidth + 1) cut.push(s); }
            el.textContent = was;
            return cut;
          })()`);
        rows.push({ tag, ...m });
        if (png) {
          const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
          writeFileSync(join(OUT, `${tag}.png`), Buffer.from(data, 'base64'));
        }
        const p = m.primary;
        console.log(
          `${tag.padEnd(24)} main ${p ? `${p.x},${p.y} ${p.w}x${p.h}${p.in ? '' : ' OUT'}` : '-'}  sub ${m.sub}${m.subCut ? ' CUT' : ''} "${m.subEx}"  unnamed ${m.unnamed}  <44 ${m.small}  font ${m.font?.px}  things ${m.things}${m.scroll ? '  SCROLLS' : ''}${m.worstCut?.length ? `  WORST CUT "${m.worstCut[0]}"` : ''}${m.spill ? `  SPILL ${m.spillEx.join(' | ')}` : ''}`,
        );
      }
    }
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
const bad = rows.filter(
  (r) => r.fail || !r.primary?.in || r.sub > 1 || r.subCut || r.worstCut?.length || r.unnamed || r.scroll || r.spill,
);
writeFileSync(join(OUT, 'title.json'), `${JSON.stringify(rows, null, 1)}\n`);
console.log(
  `\n${rows.length} cards, ${bad.length} with the main button off the first screen, a sub-line on two lines or cut short,`,
);
console.log(
  `a button with no name, a scroll or words over an edge${bad.length ? `: ${bad.map((r) => r.tag).join(' ')}` : ''}`,
);
