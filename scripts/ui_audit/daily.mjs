// The everyday pages' own ruler (U07a, §3.3.158): the More page, the day's challenges, the settings and their
// second page, the pause menu in a race, the return page after a day and after five, and (P05) the third results card
// of a session with its line about tomorrow and the look ahead behind it, in the languages and page sizes asked for
// (de and zh, all four sizes, unless told otherwise). Each screen is read by probe.mjs, and a screen
// is bad when it has
//  - `out`: a button that cannot be brought whole into view;
//  - `1word`: a block of text squeezed to one word a line;
//  - `font`: text under 11 px;
//  - `green`: more than one solid green button;
//  - `<44`: a button whose short side is under 44 px.
// With --png it saves a picture of each screen.
//
//   npm run build
//   node scripts/ui_audit/daily.mjs dist <outdir> [--lang de,zh] [--view 748x241] [--png] [--only back]
//
// `--only back` leaves out everything but the return page, the line and the look ahead.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, MORE, RACING, RESULTS, SHOWN, SUBPAGE, TITLE } from '../smoke/checks.mjs';
import { freePort, relay } from '../smoke/online.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { auditArgs } from './flow.mjs';
import { probe } from './probe.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

// the audit's saves (scripts/ui_audit/flow.mjs): every door open mid-cup; a gift left yesterday; five days
// away; the last two past the sponsors' and the league's doors, whose rows the return page has
const TODAY = Math.floor(Date.now() / 86_400_000);
const save = (more) => JSON.stringify({ ...JSON.parse(CURRENT), ...more });
const MAIN = save({ cup: { race: 1, pts: [8, 10, 6, 5, 4, 3, 2, 1] } });
// the league's week number, as src/weekly.ts has it (day 0 was a Thursday)
const WEEK = Math.floor((TODAY + 3) / 7);
const late = (w) => ({
  races: 60,
  played: 60,
  lab: { sponsor: { at: Date.now() - 86_400_000 }, league: { w, g: 3, top: Array(10).fill(9000), n: 10 } },
});
const GIFT = save({
  ...late(WEEK),
  streak: { day: TODAY - 1, n: 3, pay: 0, doubled: false },
  tmr: { g: TODAY, gc: 900, d: TODAY - 1, n: 1 },
  live: { vis: TODAY - 1 },
});
// the week that ended while they were away: its place and prize are the page's longest row
const AWAY = save({ ...late(WEEK - 1), live: { vis: TODAY - 5 } });
const CARD = `${TITLE} && !!document.querySelector('#titleinfo .morego')`;
const WB = `!!document.querySelector('.overlay.subpage.wbpage .wbtake') && ${SHOWN('#title')}`;
const REST = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/daily.mjs <dist> <outdir> [--lang de,zh] [--view 748x241] [--png]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const png = process.argv.includes('--png');
const backOnly = process.argv[process.argv.indexOf('--only') + 1] === 'back';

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
    `${tag.padEnd(14)} ${screen.padEnd(14)} out ${p.out}  1word ${p.squeezed}  font ${p.font?.px ?? '-'}  green ${p.green}  <44 ${p.small}${p.small ? ` (${p.smallEx.slice(0, 3).join(', ')})` : ''}  main ${p.primary ? (p.primary.in ? 'in' : 'OUT') : '-'}${p.squeezed ? `  "${p.squeezedEx}"` : ''}${p.out ? `  out: ${p.outEx}` : ''}${p.spill ? `  spill: ${p.spillEx.join(' | ')}` : ''}`,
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

/** The race the bot rides, to its card, with nothing left to come over it. */
async function ridden() {
  let done = false;
  for (let i = 0; i < 1500 && !done; i++) {
    done = await b.evaluate(RESULTS).catch(() => false);
    if (!done) await c.beats(30).catch(() => undefined);
  }
  return done;
}

/** Three races, then the third card and the look ahead in every size asked for (the page is laid out again). */
async function look(lang, views, query) {
  const all = (why) => views.forEach((v) => miss(`${lang}_${v.w}x${v.h}`, 'tomorrow', why));
  const LINE = `[...document.querySelectorAll('#results .tmrgo')].filter((e) => e.offsetParent)`;
  await b.open(`bot&${query}`, save({ ...late(WEEK), live: { vis: TODAY } }), views[0]);
  for (let n = 1; n <= 3; n++) {
    if (!(await ridden())) return all(`race ${n} never came home`);
    if (n === 3) break;
    await c.armResults();
    const again = await c.click('#results .again');
    // an under-geared save with cash stops in the garage first; its foot button goes racing (as in hud.mjs)
    const STOP = '#garage .gfirst, #garage .primary.gback';
    if (await c.until(`!!document.querySelector('${STOP}')?.offsetParent`, { tries: 40 })) await c.click(STOP);
    if (!again || !(await c.until(RACING, { n: 10, tries: 400 }))) return all(`race ${n + 1} never started`);
  }
  // a tap keeps the card from going on to the next race by itself (src/view/autoNext.ts)
  await c.armResults();
  await b.evaluate(`document.querySelector('#results').dispatchEvent(new Event('pointerdown', { bubbles: true }))`);
  await c.beats(900);
  await c.until(`!document.querySelector('#results .beat.on')`, { tries: 400, n: 10, real: 30 });
  for (const v of views) {
    const tag = `${lang}_${v.w}x${v.h}`;
    b.dsf = v.dsf;
    await b.cdp('Emulation.setDeviceMetricsOverride', { width: v.w, height: v.h, mobile: v.mobile });
    await c.beats(5);
    if ((await b.evaluate(`${LINE}.length`)) !== 1) {
      miss(tag, 'results', 'the line about tomorrow is not on the card once');
      continue;
    }
    await take(tag, 'results');
    await b.evaluate(`${LINE}[0].click()`);
    if (await c.until(`!!document.querySelector('.overlay.subpage.bkpage .bkidle')`, { n: 4, tries: 400, real: 25 })) {
      await take(tag, 'tomorrow');
      await c.closePage('tomorrow', RESULTS);
    } else miss(tag, 'tomorrow', 'the line opened no page');
  }
}

const port = await freePort();
const r = await relay(port);
if (!r.up) console.log('no relay: the More page will have no online door');
try {
  await b.start();
  for (const lang of langs) {
    for (const view of VIEWS.filter((v) => sizes.includes(`${v.w}x${v.h}`))) {
      b.dsf = view.dsf;
      const tag = `${lang}_${view.w}x${view.h}`;
      const query = `lang=${lang}&len=500&fakeads&relay=ws://127.0.0.1:${port}`;
      for (const step of [
        async () => backOnly || card(tag, query, view),
        () => opening(tag, query, view, 'gift', GIFT),
        () => opening(tag, query, view, 'welcome', AWAY),
      ])
        await step().catch((e) => miss(tag, '?', e instanceof Error ? e.message : String(e)));
    }
    const views = VIEWS.filter((v) => sizes.includes(`${v.w}x${v.h}`));
    await look(lang, views, `lang=${lang}&len=500&fakeads&relay=ws://127.0.0.1:${port}`).catch((e) =>
      miss(lang, 'tomorrow', e instanceof Error ? e.message : String(e)),
    );
  }
} finally {
  await b.quit();
  await r.stop();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
writeFileSync(join(OUT, 'daily.json'), `${JSON.stringify(rows, null, 1)}\n`);
const bad = rows.filter(
  (x) => x.fail || !x.font || x.out || x.squeezed || (x.font?.px ?? 99) < 11 || x.green > 1 || x.small || x.spill,
);
const sum = (k) => rows.reduce((n, x) => n + (x[k] ?? 0), 0);
const minFont = Math.min(...rows.map((x) => x.font?.px ?? 99));
const greens = rows.filter((x) => x.green > 1).length;
console.log(
  `\n${rows.length} screens, ${bad.length} bad: out ${sum('out')}, one word a line ${sum('squeezed')}, smallest text ${minFont} px, pages with two or more solid greens ${greens}, buttons under 44 px ${sum('small')}, words over an edge ${sum('spill')}`,
);
if (bad.length) console.log(`bad: ${bad.map((x) => `${x.tag}_${x.screen}`).join(' ')}`);
