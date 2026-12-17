// Screenshots for a UI audit: every screen a player sees, in German and Chinese, at two desktop sizes and
// the Galaxy A16's two page sizes. The built game runs in the smoke test's headless Chrome (scripts/smoke/),
// on its fake clock, with the stand-in platform of `?fakeads` (rewarded-ad buttons and a store, as on a host
// that has both) and a relay of our own (the online door and its lobby).
//
//   node scripts/ui_audit_shots.mjs dist <outdir>                       (after `npx vite build`)
//   node scripts/ui_audit_shots.mjs dist <outdir> --lang de --view 384x636
//
// One PNG per screen, page size and language: <lang>_<WxH>_<nn>_<screen>.png (scripts/ui_audit/session.mjs
// has the list). A screen that cannot be reached is skipped and listed with its reason at the end; nothing
// is drawn by hand. The event race needs an event on today (UTC): they run from Wednesday-Friday to Sunday.
// scripts/ui_audit/sheet.py lays the PNGs out as contact sheets.

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { sleep } from './smoke/browser.mjs';
import { Checks, MORE, PAGE, RACING, SHOWN, SUBPAGE, TITLE } from './smoke/checks.mjs';
import { freePort, relay } from './smoke/online.mjs';
import { CURRENT } from './smoke/shim.mjs';
import { SCREENS, Session, ShotBrowser, VIEWS } from './ui_audit/session.mjs';

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? '' : (argv[i + 1] ?? '');
};
if (argv.length < 2 || argv[0].startsWith('--') || argv[1].startsWith('--')) {
  console.error('usage: node scripts/ui_audit_shots.mjs <dist> <outdir> [--lang de,zh] [--view 1280x720,...]');
  process.exit(2);
}
const DIR = resolve(argv[0]);
const OUT = resolve(argv[1]);
const LANGS = (flag('lang') || 'de,zh').split(',');
const SIZES = flag('view') ? flag('view').split(',') : VIEWS.map((v) => `${v.w}x${v.h}`);
mkdirSync(OUT, { recursive: true });

// The saves. The smoke test's save in today's format (past race 24: every door open, the garage's four
// tabs, a rebuild behind it), mid-cup with a table that has been ridden for; the same before the cup's
// last race; one that left a gift yesterday (src/tomorrow.ts); one last seen five days ago (src/welcome.ts).
const TODAY = Math.floor(Date.now() / 86_400_000);
const save = (more) => JSON.stringify({ ...JSON.parse(CURRENT), ...more });
const MAIN = save({ cup: { race: 1, pts: [8, 10, 6, 5, 4, 3, 2, 1] } });
const FINAL = save({ cup: { race: 3, pts: [22, 26, 17, 15, 12, 10, 9, 6] } });
const GIFT = save({
  streak: { day: TODAY - 1, n: 3, pay: 0, doubled: false },
  tmr: { g: TODAY, gc: 900, d: TODAY - 1, n: 1 },
  live: { vis: TODAY - 1 },
});
const AWAY = save({ live: { vis: TODAY - 5 } });

const inPage = (sel) => `!!document.querySelector('.overlay.subpage:not(.morepage) ${sel}')`;
const GARAGE = `${SHOWN('#garage')} && !!document.querySelector('#garage .gback')`;
const MP = `document.querySelector('.overlay.mppage')`;
const BOOT_RACE = ['hud_start', 'hud_race', 'pause', 'results_cup', 'clean_race', 'clean_results'];
const ELSEWHERE = ['results_final', 'division', 'gift', 'welcome'];
const ON_TITLE = SCREENS.filter((n) => !BOOT_RACE.includes(n) && !ELSEWHERE.includes(n));
/** The pages off the card that need nothing but their door: the screen, the door, what the page holds. */
const PAGES = [
  ['shop', '.storego', inPage('.store .buy')],
  ['daily', '#titleinfo .dailygo', inPage('.dracego')],
  ['profile', '.profgo', inPage('.prof .tl')],
  ['calendar', '#titleinfo .calgo', inPage('.cals .cal.now')],
  ['week', '#titleinfo .wkgo', inPage('.wkban b')],
  ['book', '#titleinfo .achsgo', inPage('.book .pg *')],
  ['track', '#titleinfo .trkgo', inPage('.trows .trow')],
  ['free', '#titleinfo .freego', inPage('.pick')],
];

/** The race the boot starts: its countdown, the road a few seconds in, the pause menu, its results. */
async function bootRace(s) {
  const { b, c } = s;
  // the rivals' and the scenery's chunks land in real time; the countdown runs on the fake clock
  await sleep(1200);
  await c.beats(45);
  if (await b.evaluate('__game.world.countdown > 0')) await s.shot('hud_start');
  else s.skip('hud_start', 'the countdown was over before the first frame');
  if (!(await c.until(RACING, { n: 10, tries: 200 })))
    return BOOT_RACE.forEach((n) => s.skip(n, 'the race never started'));
  await c.beats(240);
  await s.shot('hud_race');
  await s.clean('clean_race');
  if ((await c.click('#hud .pausebtn')) && (await c.until(SHOWN('#paused')))) {
    await s.shot('pause');
    await c.click('#paused [data-a=resume]');
    await c.until(`!(${SHOWN('#paused')})`);
  } else s.skip('pause', 'the pause button opened no menu');
  if (!(await s.toResults())) return BOOT_RACE.forEach((n) => s.skip(n, 'the race never reached its results'));
  await s.resultsAtRest();
  await s.shot('results_cup');
  await s.clean('clean_results');
}

/** The garage off the title card: its tabs, and the rebuild's page off its head. */
async function garage(s) {
  const { c } = s;
  const tabs = { garage_upgrades: 'up', garage_rides: 'rides', garage_looks: 'looks', garage_pit: 'pit' };
  if (!((await c.press('garage', '#titleinfo .garagego')) && (await c.until(GARAGE))))
    return [...Object.keys(tabs), 'rebuild'].forEach((n) => s.skip(n, 'the garage did not open'));
  // the show stand behind the card comes in its own chunk
  await c.until(`!!document.querySelector('#garage.showcase')`, { tries: 100 });
  for (const [screen, tab] of Object.entries(tabs)) {
    const on = `!!document.querySelector('#garage button.tab.on[data-tab=${tab}]')`;
    if ((await c.click(`#garage button.tab[data-tab=${tab}]`)) && (await c.until(on, { tries: 60 }))) {
      await c.beats(30);
      await s.shot(screen);
    } else s.skip(screen, `the garage has no ${tab} tab`);
  }
  const RB = '.overlay.subpage.rebirth';
  if ((await c.click('#garage .rbopen')) && (await c.until(`!!document.querySelector('${RB} .rbgo, ${RB} .rbneed')`))) {
    await s.shot('rebuild');
    await c.click(`${RB} .back`);
    await c.until(`!document.querySelector('${RB}')`);
  } else s.skip('rebuild', 'the garage has no rebuild button');
  await c.click('#garage .gback');
  await c.until(TITLE);
}

/** The settings (the pause menu's card, opened from the title) and their second page. */
async function settings(s) {
  const { c } = s;
  if (!((await c.press('settings', '#titleinfo .optsgo')) && (await c.until(SHOWN('#paused')))))
    return ['settings', 'settings_more'].forEach((n) => s.skip(n, 'the settings did not open'));
  await s.shot('settings');
  if ((await c.click('#paused [data-a="more"]')) && (await c.until(`!!document.querySelector('#paused [data-m]')`))) {
    await s.shot('settings_more');
    await c.click('#paused [data-a="back"]');
  } else s.skip('settings_more', 'the settings have no second page');
  await c.click('#paused [data-a=resume]');
  await c.until(`${TITLE} && !(${SHOWN('#paused')})`);
}

/** The dummy launch over the title card. */
async function launch(s) {
  const { c } = s;
  if (
    !((await c.press('launch', '#titleinfo .launchgo')) && (await c.until(`!!document.querySelector('.launch .lx')`)))
  )
    return s.skip('launch', 'the launch did not open');
  await c.beats(120);
  await s.shot('launch');
  await c.click('.launch .lx');
  await c.until(TITLE);
}

/** The event's page, and a run of it to its results where an event is on today. */
async function event(s) {
  const { b, c } = s;
  if (!((await c.press('event', '#titleinfo .evgo')) && (await c.until(`${SUBPAGE} && ${inPage('.evban b')}`))))
    return ['event', 'results_event'].forEach((n) => s.skip(n, 'the event page did not open'));
  await c.beats(20);
  await s.shot('event');
  if (!(await b.evaluate(inPage('.evboardgo'))))
    console.log(' note: no "event points" board button (no Bridge here, so no leaderboards)');
  if (!(await c.click('.evride', PAGE))) {
    s.skip('results_event', `no event is on today (UTC day ${TODAY}), so its page has no ride button`);
    return c.closePage('event');
  }
  if (!((await c.until(RACING, { n: 30, tries: 200 })) && (await s.toResults())))
    return s.skip('results_event', 'the event run never reached its results');
  await s.resultsAtRest();
  await s.shot('results_event');
  await s.home();
}

/** The online page on our relay: the room list, then a room of our own. Left by the next page load. */
async function online(s) {
  const { c } = s;
  const none = (why) => ['mp_rooms', 'mp_lobby'].forEach((n) => s.skip(n, why));
  if (!(await c.viaMore('.mpgo'))) return none('no online door on the More page');
  if (!(await c.until(`!!(${MP}) && !!${MP}.querySelector('.mprooms .mpnone, .mprooms .mproom')`, { tries: 300 })))
    return none('the room list never came');
  await s.shot('mp_rooms');
  await c.click('.mpnew', MP);
  if (!(await c.until(`!!(${MP}) && !!${MP}.querySelector('.mplobby')`, { tries: 300, real: 20 })))
    return s.skip('mp_lobby', 'the relay opened no room');
  await c.beats(20);
  await s.shot('mp_lobby');
}

/** Everything one page load with the main save reaches. */
async function mainLoad(s, query) {
  const { b, c } = s;
  await b.open(query, MAIN, s.view);
  if (!(await c.booted(s.tag))) return [...BOOT_RACE, ...ON_TITLE].forEach((n) => s.skip(n, 'the game did not boot'));
  await bootRace(s);
  if (!(await s.home())) return ON_TITLE.forEach((n) => s.skip(n, 'the title card never came back'));
  await c.beats(60);
  await s.shot('title');
  await s.clean('clean_title');
  // the More page: its online door shows once the relay has answered, in real time
  if ((await c.click('#titleinfo .morego')) && (await c.until(`!!(${MORE})`))) {
    await c.until(`!!${MORE}.querySelector('.mpgo')`, { tries: 150, real: 20 });
    await s.shot('more');
    await c.closePage('more');
  } else s.skip('more', 'the card has no More button');
  await garage(s);
  for (const [screen, door, ready] of PAGES) await s.page(screen, door, ready);
  await settings(s);
  await launch(s);
  await event(s);
  await online(s);
}

/** The cup's last race, to its results (the podium on the way, when the bot makes the top three). */
async function finalLoad(s, query) {
  await s.b.open(query, FINAL, s.view);
  if (!((await s.c.booted(`${s.tag} final`)) && (await s.toResults())))
    return s.skip('results_final', 'the cup final never reached its results');
  await s.resultsAtRest();
  await s.shot('results_final');
  s.skip('podium', 'the bot finished no cup race in the top three');
  // between cups the card says where the next one starts, and has the door to move it
  if (await s.home()) await s.page('division', '#titleinfo .stopgo', inPage('.pick'));
  else s.skip('division', 'the title card never came back after the cup');
}

/** A page the title opens by itself on a returning player's load (no bot: the boot shows the card). */
async function onOpening(s, query, screen, saved) {
  await s.b.open(query.replace(/^bot&/, ''), saved, s.view);
  const up = `!!document.querySelector('.overlay.subpage.wbpage .wbtake') && ${SHOWN('#title')}`;
  if (!(await s.c.until(up, { n: 4, tries: 400, real: 25 }))) return s.skip(screen, 'the title opened no such page');
  await s.c.beats(30);
  await s.shot(screen);
}

const b = new ShotBrowser(DIR, 1280, 720);
const c = new Checks(b, '');
const sessions = [];
const port = await freePort();
const r = await relay(port);
if (!r.up) console.log(`no relay (the online screens will be skipped): ${r.said().slice(-300)}`);
try {
  await b.start();
  for (const lang of LANGS) {
    for (const view of VIEWS.filter((v) => SIZES.includes(`${v.w}x${v.h}`))) {
      const s = new Session(b, c, OUT, lang, view);
      sessions.push(s);
      b.dsf = view.dsf;
      console.log(`\n-- ${s.tag}`);
      const query = `bot&lang=${lang}&len=500&fakeads&relay=ws://127.0.0.1:${port}`;
      for (const load of [
        () => mainLoad(s, query),
        () => finalLoad(s, query),
        () => onOpening(s, query, 'gift', GIFT),
        () => onOpening(s, query, 'welcome', AWAY),
      ]) {
        try {
          await load();
        } catch (e) {
          console.log(`FAIL  ${s.tag}: ${e instanceof Error ? e.message : e}`);
        }
      }
      for (const n of SCREENS)
        if (!s.has(n) && (lang === 'de' || !n.startsWith('clean_'))) s.skip(n, 'a step before it failed');
    }
  }
} finally {
  await b.quit();
  await r.stop();
}

for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
const shots = sessions.reduce((n, s) => n + s.done.size, 0);
console.log(`\n${shots} screenshots in ${OUT}`);
for (const s of sessions) for (const [n, why] of s.skipped) console.log(`skipped ${s.tag} ${n}: ${why}`);
