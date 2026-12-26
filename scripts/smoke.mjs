// The headless smoke test (S03; T03 split it into scripts/smoke/ and gave it the screens S11–S17 added):
// the built game in headless Chrome, on a fake clock the script steps itself, in runs that each load
// the game afresh with a save of their own --
//
//   veteran    a veteran's race, its results, the garage, every door on the title card, the three side
//              races and the garage stop (S03's whole test)
//   screens    a save in today's format with every S11–S17 field in use: the profile, the calendar, the
//              week page and its theme race, the book, settings page 2, the garage's looks, pit and
//              licence office, the free picker's ghost and dare box, and no store where nothing is sold
//   store      the same save where the host sells something (?fakeads): the store, and one thing bought
//   shop       the same, by the other ways: the starter pack's line, the lobby's door, the bag beside a price (P08)
//   fresh      a new player's title card and its More page after races 1 to 6 (T06: one new door a race)
//   portrait   a phone held upright, 390 × 844
//   event      an event run to its results, on the week's event day (U03)
//   blocked    two chunks the network will not give, then gives; the crash lab's rules refused and stalled
//   saveFail   storage that refuses the save for two races, then takes it (X01)
//   offline    no relay answers: the More page has no online door (T17)
//   online     a relay of our own, and one race on it between this desktop and a phone (T17)
//   news       the page of what is new, by its door in the lobby: every row, and the way in from one (P15)
//   back       three races, the look ahead at tomorrow, and the day after: the return page pays once (P05)
//   dare       a friend's challenge link: the line that carries it, and the card it opens (§3.3.177)
//
// It fails if the page throws, logs an error, misses a screen it should reach, or draws an all-black canvas.
//
//   node scripts/smoke.mjs dist                 (npm run smoke, after a build)
//   node scripts/smoke.mjs dist --shots shots   (and a PNG at every checkpoint)
//   node scripts/smoke.mjs dist --only screens  (one run)
//
// CHROME=/path/to/chrome picks the browser.

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Browser, sleep } from './smoke/browser.mjs';
import { Checks } from './smoke/checks.mjs';
import { veteran } from './smoke/veteran.mjs';
import { screens, store } from './smoke/screens.mjs';
import { shop } from './smoke/shop.mjs';
import { blocked, fresh, portrait } from './smoke/edges.mjs';
import { saveFail } from './smoke/saveFail.mjs';
import { offline, online } from './smoke/online.mjs';
import { event } from './smoke/event.mjs';
import { dare } from './smoke/dare.mjs';
import { news } from './smoke/news.mjs';
import { back } from './smoke/back.mjs';

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? '' : (argv[i + 1] ?? '');
};
const DIR = resolve(argv[0] && !argv[0].startsWith('--') ? argv[0] : 'dist');
const SHOTS = flag('shots') ? resolve(flag('shots')) : '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const RUNS = {
  veteran,
  screens,
  store,
  shop,
  fresh,
  portrait,
  event,
  blocked,
  saveFail,
  offline,
  online,
  dare,
  news,
  back,
};
const only = flag('only');
if (only && !RUNS[only]) {
  console.error(`no run called ${only} (${Object.keys(RUNS).join(', ')})`);
  process.exit(2);
}

const b = new Browser(DIR, 1280, 720);
const c = new Checks(b, SHOTS);
try {
  await b.start();
  for (const [name, run] of Object.entries(RUNS)) {
    if (only && name !== only) continue;
    console.log(`\n-- ${name}`);
    try {
      await run(b, c);
      await sleep(200); // a late rejection still lands in the log
    } catch (e) {
      c.mark(`${name}: the run itself`, false, e instanceof Error ? e.message : String(e));
    }
  }
} catch (e) {
  c.mark('the browser', false, e instanceof Error ? e.message : String(e));
}

for (const e of b.errors) console.log(`ERROR ${e}`);
console.log(`\n${c.passed.length} checkpoints passed, ${c.failed.length} failed, ${b.errors.length} page errors`);
await b.quit();
process.exit(c.failed.length || b.errors.length ? 1 : 0);
