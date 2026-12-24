// The A16 checklist in headless Chrome at two phone sizes, for when the phone is away (§3.3.164). Mobile and
// touch emulation at dsf 2; every press is a real CDP touch tap at the button's centre, after checking that the
// button is on screen, is the topmost thing there and is at least 44 px each way. A new player plays the first
// cup (with the garage stop before race 2), goes home, opens the garage, More, daily and settings; a returning
// player wears a paint and buys a hat; the next day's visit takes tomorrow's gift. Screenshots and a log per
// size go to <out>; the exit code is the number of failed steps.
//   npm run build && node scripts/phone_pass.mjs dist <out> [portrait|short]
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sleep } from './smoke/browser.mjs';
import { BOOTED, Checks, MORE, RACING, RESULTS, SHOWN, TITLE } from './smoke/checks.mjs';
import { CURRENT } from './smoke/shim.mjs';
import { ShotBrowser } from './ui_audit/session.mjs';

const VIEWS = { portrait: { w: 384, h: 636, mobile: true }, short: { w: 748, h: 241, mobile: true } };
/** The title with nothing over it, read from the page alone (only a `?bot` page has `__game`). */
const BARE_TITLE = `!document.querySelector('#title').classList.contains('hidden') && !document.querySelector('.launch') && !document.querySelector('.overlay.subpage')`;
const FINISH = `document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`;

async function pass(dist, out, which) {
  const view = VIEWS[which];
  const b = new ShotBrowser(resolve(dist), view.w, view.h);
  b.dsf = 2;
  const c = new Checks(b, '');
  const log = [];
  let fails = 0;
  const note = (ok, what) => {
    if (!ok) fails++;
    log.push(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  };
  let n = 0;
  const shot = async (name) => {
    await b.evaluate(FINISH);
    await c.beats(2);
    const { data } = await b.cdp('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${out}/${which}-${String(++n).padStart(2, '0')}-${name}.png`, Buffer.from(data, 'base64'));
  };
  /** A touch tap on the first shown match of `sel`: false if it is missing, off screen or covered. */
  const tap = async (sel, what) => {
    await b.evaluate(FINISH);
    const at = await b.evaluate(`(() => {
      const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.getClientRects().length);
      if (!e) return 'missing';
      e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return 'off screen ' + Math.round(x) + ',' + Math.round(y);
      const top = document.elementFromPoint(x, y);
      if (!top || !(top === e || e.contains(top))) return 'covered by ' + (top ? top.tagName + '.' + top.className : 'nothing');
      return { x, y, w: Math.round(r.width), h: Math.round(r.height) };
    })()`);
    if (typeof at === 'string') {
      note(false, `tap ${what}: ${at}`);
      return false;
    }
    for (const type of ['touchStart', 'touchEnd'])
      await b.cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: at.x, y: at.y }] });
    await sleep(60);
    await c.beats(6);
    note(at.w >= 44 && at.h >= 44, `tap ${what} (${at.w}x${at.h})`);
    return true;
  };
  const reach = async (expr, what, opts) => {
    const ok = await c.until(expr, opts);
    note(ok, what);
    return ok;
  };
  const cash = () => b.evaluate('__game.save.cash');
  /** Both purses on the garage page (cash and show money), for a page without `__game`. */
  const purse = () =>
    b.evaluate(
      `[...document.querySelectorAll('#garage .gpurse b')].reduce((t, x) => t + +(x.textContent.replace(/[^0-9]/g, '') || 0), 0)`,
    );

  try {
    await b.start();
    // 1. a new player (no save) opens the game: straight into race 1; the bot rides the cup
    await b.open('bot', null, view);
    await reach(BOOTED, 'a new player boots into race 1', { n: 2, tries: 600, real: 50 });
    await reach(RACING, 'race 1 starts', { n: 30, tries: 200 });
    await c.beats(200);
    await shot('race1');
    for (let race = 1; race <= 3; race++) {
      if (race > 1) {
        // a new player may be stopped in the garage before the race (the first upgrade, §3.3.64): fit it
        for (let i = 0; i < 200 && !(await b.evaluate(RACING).catch(() => false)); i++) {
          if (
            await b
              .evaluate(`${SHOWN('#garage')} && !!document.querySelector('#garage button.primary')`)
              .catch(() => false)
          ) {
            const before = await cash();
            await shot(`stop-before-race${race}`);
            await tap('#garage button.primary', `garage stop before race ${race}: fit the upgrade`);
            await c.beats(30);
            await sleep(200);
            const after = await cash();
            note(after < before, `garage stop: upgrade bought (cash ${before} -> ${after})`);
            await c.until(`!(${SHOWN('#garage')})`, { tries: 100 });
          }
          await c.beats(10);
          await sleep(5);
        }
        await reach(RACING, `race ${race} starts`, { n: 30, tries: 300 });
        await c.beats(300);
        await shot(`race${race}`);
      }
      let at = '';
      for (let i = 0; i < 1500 && at !== 'results'; i++) {
        at = await b
          .evaluate(`${RESULTS} ? 'results' : (__game.flow && __game.flow.over === 'podium') ? 'podium' : ''`)
          .catch(() => '');
        if (at === 'podium' && !log.some((l) => l.includes('podium'))) {
          await c.beats(60);
          await shot('podium');
          note(true, 'podium shown');
        }
        await sleep(2);
        await c.beats(30).catch(() => undefined);
      }
      note(at === 'results', `race ${race} results`);
      await c.beats(90);
      await sleep(800);
      await shot(`results${race}`);
      if (race < 3) await tap('#results .again', `results ${race}: next race`);
      else {
        // the cup is over; main menu sits in the fold (§3.3.151)
        if (await b.evaluate(`!!document.querySelector('#results .home')?.closest('details:not([open])')`))
          await tap('#results details.more > summary', 'results: open the fold');
        await c.beats(20);
        await shot('results-fold');
        await tap('#results .home', 'results: main menu');
      }
    }
    await reach(TITLE, 'back on the title after the cup', { tries: 400 });
    await sleep(500);
    await shot('title');
    const cupSave = await b.evaluate('JSON.stringify(__game.save)');
    // 2. the garage: buy one upgrade
    await b.evaluate('__game.save.cash = Math.max(__game.save.cash, 5000)');
    if (await tap('#titleinfo .garagego', 'title: garage')) {
      await reach(SHOWN('#garage'), 'garage opens');
      await tap('#garage button.tab[data-tab=up]', 'garage: upgrades tab');
      const before = await cash();
      if (await tap('#garage button[data-k]:not(:disabled)', 'garage: buy an upgrade')) {
        await sleep(300);
        const after = await cash();
        note(after < before, `upgrade bought (cash ${before} -> ${after})`);
      }
      await shot('garage-up');
      await tap('#garage .gback', 'garage: back');
      await reach(TITLE, 'garage closed');
    }
    // 3. More, daily, settings
    if (await tap('#titleinfo .morego, #titleinfo .more', 'title: More')) {
      await reach(`!!${MORE}`, 'More opens');
      await shot('more');
      await tap('.overlay.morepage .back', 'More: back');
      await reach(TITLE, 'More closed');
    }
    if (await tap('#titleinfo .dailygo', 'title: daily')) {
      await reach(`!!document.querySelector('.overlay.subpage')`, 'daily opens');
      await shot('daily');
      await tap('.overlay.subpage .back', 'daily: back');
      await reach(TITLE, 'daily closed');
    }
    if (await tap('#titleinfo .optsgo', 'title: settings')) {
      await reach(SHOWN('#paused'), 'settings open');
      await shot('settings');
      await tap('#paused .tg', 'settings: a switch');
      await tap('#paused .tg', 'settings: the switch back');
      await tap('#paused [data-a="more"]', 'settings: second page');
      await shot('settings-more');
      await tap('#paused [data-a="back"]', 'settings: back');
      await tap('#paused [data-a=resume]', 'settings: close');
      await reach(TITLE, 'settings closed');
    }
    // 4. a returning player's garage (looks open): put on an owned paint, buy a hat and wear it
    await b.open('', CURRENT, view);
    await c.until(`!!document.querySelector('#titleinfo .garagego')`, { n: 4, tries: 400, real: 25 });
    await sleep(500);
    await c.beats(30);
    await b.evaluate(`document.querySelectorAll('.overlay.subpage .back, .launch .close').forEach((x) => x.click())`);
    await c.beats(30);
    if (await tap('#titleinfo .garagego', 'returning player: garage')) {
      await reach(SHOWN('#garage'), 'garage opens');
      await tap('#garage button.tab[data-tab=looks]', 'garage: looks tab');
      if (await tap('#garage .paint[data-p].owned', 'looks: put on an owned paint'))
        note(
          await b.evaluate(`!!document.querySelector('#garage .paint[data-p].on:not([data-p="0"])')`),
          'the paint is on',
        );
      const before = await purse();
      if (await tap('#garage .paint.hat.buy:not(:disabled)', 'looks: buy a hat')) {
        await sleep(300);
        const after = await purse();
        note(after < before, `hat bought (purses ${before} -> ${after})`);
        note(await b.evaluate(`!!document.querySelector('#garage .paint.hat.on:not([data-h="0"])')`), 'the hat is on');
      }
      await c.beats(30);
      await shot('garage-looks');
      await tap('#garage .gback', 'garage: back');
    }
    // 5. the next day's visit after the cup: tomorrow's gift
    const today = Math.floor(Date.now() / 86_400_000);
    const gift = JSON.stringify({
      ...JSON.parse(cupSave),
      streak: { day: today - 1, n: 3, pay: 0, doubled: false },
      tmr: { g: today, gc: 900, d: today - 1, n: 1 },
      live: { vis: today - 1 },
    });
    await b.open('', gift, view);
    const opts = { n: 4, tries: 400, real: 25 };
    if (await reach(`!!document.querySelector('.overlay.subpage .wbtake')`, 'the gift opens on the next visit', opts)) {
      await shot('gift');
      await tap('.overlay.subpage .wbtake', 'gift: take');
      if (await reach(BARE_TITLE, 'gift taken, title')) await shot('after-gift');
    }
    note(b.errors.length === 0, `page errors: ${b.errors.length} ${JSON.stringify(b.errors.slice(0, 3))}`);
  } catch (e) {
    note(false, `threw ${e.stack}`);
  } finally {
    writeFileSync(`${out}/${which}.log`, log.join('\n'));
    await b.quit();
  }
  return { which, log, fails };
}

const [dist = 'dist', out = 'phone-pass', only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const runs = await Promise.all((only ? [only] : Object.keys(VIEWS)).map((v) => pass(dist, out, v)));
let fails = 0;
for (const r of runs) {
  console.log(`${r.which}: ${r.log.length - r.fails}/${r.log.length} ok`);
  for (const l of r.log.filter((x) => !x.startsWith('ok'))) console.log(`  ${l}`);
  fails += r.fails;
}
process.exit(fails);
