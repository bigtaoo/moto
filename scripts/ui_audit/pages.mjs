// The everyday pages' own ruler (U07a, §3.3.158): the More page, the day's challenges, the settings and their
// second page, the pause menu in a race, tomorrow's gift and the welcome back, in the languages and page sizes
// asked for (de and zh, all four sizes, unless told otherwise). Each screen is read by probe.mjs, and a screen
// is bad when it has
//  - `out`: a button that cannot be brought whole into view;
//  - `1word`: a block of text squeezed to one word a line;
//  - `font`: text under 11 px;
//  - `green`: more than one solid green button;
//  - `<44`: a button whose short side is under 44 px.
// With --png it saves a picture of each screen.
//
//   npm run build
//   node scripts/ui_audit/pages.mjs dist <outdir> [--lang de,zh] [--view 748x241] [--png]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, MORE, RACING, RESULTS, SHOWN, SUBPAGE, TITLE } from '../smoke/checks.mjs';
import { freePort, relay } from '../smoke/online.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { auditArgs } from './flow.mjs';
import { probe } from './probe.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

// the audit's saves (scripts/ui_audit/flow.mjs): every door open mid-cup; a gift left yesterday; five days away
const TODAY = Math.floor(Date.now() / 86_400_000);
const save = (more) => JSON.stringify({ ...JSON.parse(CURRENT), ...more });
const MAIN = save({ cup: { race: 1, pts: [8, 10, 6, 5, 4, 3, 2, 1] } });
const GIFT = save({
  streak: { day: TODAY - 1, n: 3, pay: 0, doubled: false },
  tmr: { g: TODAY, gc: 900, d: TODAY - 1, n: 1 },
  live: { vis: TODAY - 1 },
});
const AWAY = save({ live: { vis: TODAY - 5 } });
const CARD = `${TITLE} && !!document.querySelector('#titleinfo .morego')`;
const WB = `!!document.querySelector('.overlay.subpage.wbpage .wbtake') && ${SHOWN('#title')}`;
const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/pages.mjs <dist> <outdir> [--lang de,zh] [--view 748x241] [--png]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const png = process.argv.includes('--png');

const b = new ShotBrowser(resolve(dist), 1280, 720);
const c = new Checks(b, '');
const rows = [];

async function take(tag, screen) {
  await b.evaluate('document.fonts.ready.then(() => true)').catch(() => false);
  await sleep(300);
  await c.beats(30);
  await b.evaluate(REST);
  const p = await b.evaluate(`(${probe})()`);
  const row = { tag, screen, ...p };
  rows.push(row);
  if (png) {
    const { data } = await b.cdp('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
    });
    writeFileSync(join(OUT, `${tag}_${screen}.png`), Buffer.from(data, 'base64'));
  }
  console.log(
    `${tag.padEnd(14)} ${screen.padEnd(14)} out ${p.out}  1word ${p.squeezed}  font ${p.font?.px ?? '-'}  green ${p.green}  <44 ${p.small}${p.small ? ` (${p.smallEx.slice(0, 3).join(', ')})` : ''}  main ${p.primary ? (p.primary.in ? 'in' : 'OUT') : '-'}${p.squeezed ? `  "${p.squeezedEx}"` : ''}${p.out ? `  out: ${p.outEx}` : ''}`,
  );
}
const miss = (tag, screen, why) => {
  rows.push({ tag, screen, fail: why });
  console.log(`${tag.padEnd(14)} ${screen.padEnd(14)} FAIL ${why}`);
};

/** The pause menu in the race the bot starts at boot, then that race's results, home, and the card's pages. */
async function card(tag, query, view) {
  await b.open(`bot&${query}`, MAIN, view);
  if (!(await c.until(RACING, { n: 10, tries: 400 }))) return miss(tag, 'pause', 'the race never started');
  await c.beats(60);
  if ((await c.click('#hud .pausebtn')) && (await c.until(SHOWN('#paused')))) {
    await take(tag, 'pause');
    await c.click('#paused [data-a=resume]');
    await c.until(`!(${SHOWN('#paused')})`);
  } else miss(tag, 'pause', 'no pause menu');
  let done = false;
  for (let i = 0; i < 1500 && !done; i++) {
    done = await b.evaluate(RESULTS).catch(() => false);
    if (!done) await c.beats(30).catch(() => undefined);
  }
  await c.armResults();
  if (!(done && (await c.click('#results .home')) && (await c.until(CARD, { tries: 400 }))))
    return miss(tag, 'more', 'the title never came');
  await c.beats(30);
  if ((await c.click('#titleinfo .morego')) && (await c.until(`!!(${MORE})`))) {
    await c.until(`!!${MORE}.querySelector('.mpgo')`, { tries: 150, real: 20 });
    await take(tag, 'more');
    await c.closePage('more');
  } else miss(tag, 'more', 'no More page');
  const daily = `${SUBPAGE} && !!document.querySelector('.overlay.subpage .dracego')`;
  if ((await c.press('daily', '#titleinfo .dailygo')) && (await c.until(daily))) {
    await take(tag, 'daily');
    await c.closePage('daily');
  } else miss(tag, 'daily', 'no daily page');
  if ((await c.press('settings', '#titleinfo .optsgo')) && (await c.until(SHOWN('#paused')))) {
    await take(tag, 'settings');
    if ((await c.click('#paused [data-a="more"]')) && (await c.until(`!!document.querySelector('#paused [data-m]')`))) {
      await take(tag, 'settings_more');
      await c.click('#paused [data-a="back"]');
    } else miss(tag, 'settings_more', 'no second page');
    await c.click('#paused [data-a=resume]');
    await c.until(`${TITLE} && !(${SHOWN('#paused')})`);
  } else miss(tag, 'settings', 'no settings');
}

/** A page the title opens by itself on a returning player's load. */
async function opening(tag, query, view, screen, saved) {
  await b.open(query, saved, view);
  if (await c.until(WB, { n: 4, tries: 400, real: 25 })) await take(tag, screen);
  else miss(tag, screen, 'the title opened no such page');
}

const port = await freePort();
const r = await relay(port);
if (!r.up) console.log('no relay: the More page will have no online door');
try {
  await b.start();
  for (const lang of langs)
    for (const view of VIEWS.filter((v) => sizes.includes(`${v.w}x${v.h}`))) {
      b.dsf = view.dsf;
      const tag = `${lang}_${view.w}x${view.h}`;
      const query = `lang=${lang}&len=500&fakeads&relay=ws://127.0.0.1:${port}`;
      for (const step of [
        () => card(tag, query, view),
        () => opening(tag, query, view, 'gift', GIFT),
        () => opening(tag, query, view, 'welcome', AWAY),
      ])
        await step().catch((e) => miss(tag, '?', e instanceof Error ? e.message : String(e)));
    }
} finally {
  await b.quit();
  await r.stop();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
writeFileSync(join(OUT, 'pages.json'), `${JSON.stringify(rows, null, 1)}\n`);
const bad = rows.filter((x) => x.fail || x.out || x.squeezed || (x.font?.px ?? 99) < 11 || x.green > 1 || x.small);
const sum = (k) => rows.reduce((n, x) => n + (x[k] ?? 0), 0);
const minFont = Math.min(...rows.map((x) => x.font?.px ?? 99));
const greens = rows.filter((x) => x.green > 1).length;
console.log(
  `\n${rows.length} screens, ${bad.length} bad: out ${sum('out')}, one word a line ${sum('squeezed')}, smallest text ${minFont} px, pages with two or more solid greens ${greens}, buttons under 44 px ${sum('small')}`,
);
if (bad.length) console.log(`bad: ${bad.map((x) => `${x.tag}_${x.screen}`).join(' ')}`);
