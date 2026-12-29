// §3.3.257: the five saves the upgrade check starts from, each written by the real r65 (the version in the
// portal's catalog, commit ef520a3) in a real browser. Where a career would take days to ride, some fields of a
// save r65 wrote are set by hand (EDITS says which) and r65 then rides another race on it, so that what is kept
// has been read, checked and written by r65 itself.
//
// `make` returns one snapshot of the whole storage for each: the save, its backup, the ghosts and the till.

import { SHOWN } from '../smoke/checks.mjs';
import { OLD } from './tab.mjs';
import { PG } from './page.mjs';

const BOT = 'bot&len=500';
const AWAY = `!(${SHOWN('#title')}) && !(${SHOWN('#results')}) && !document.querySelector('.overlay.subpage')`;

/** What is set by hand, by save. The rest of each is as r65 wrote it. */
export const EDITS = {
  middle: { cash: 60_000, show: 2_500 },
  late: {
    races: 260,
    played: 300,
    div: 3,
    reach: 4,
    tier: 2,
    endless: 2,
    titles: 11,
    cash: 480_000,
    show: 9_000,
    up: { top: 6, steer: 5, hp: 5 },
    tune: { top: 2, steer: 1, hp: 1 },
    cup: { race: 1, pts: [] },
    dpts: 640,
    launchBest: 210,
    life: { kos: 900, wins: 120 },
    grudges: [2, 5],
    carry: 'bat',
    lang: 'de',
    musicVol: 0.4,
    sfxVol: 0.7,
    hapticsOff: true,
    calm: true,
    pit: { insure: true },
  },
  paid: { trial: 2 },
};

/** One race by the bot from the boot to its results, which is when the save is written. */
async function ride(tab, how) {
  await tab.open(OLD, BOT, how);
  return tab.results();
}

/** Set fields of the save in both its slots, as if r65 had written them. */
export async function edit(tab, set, bridge = true) {
  await tab.blank();
  await tab.evaluate(`(() => {
    for (const k of ${JSON.stringify(bridge ? [`${PG}save`, `${PG}save_bak`] : ['dummy-brawl-v1', 'dummy-brawl-v1-bak'])}) {
      const s = JSON.parse(localStorage.getItem(k) || 'null');
      if (s) localStorage.setItem(k, JSON.stringify((${set})(s)));
    }
  })()`);
}
const merge = (o) => `(s) => ({ ...s, ...${JSON.stringify(o)} })`;

/** The title card of r65, no bot: what a player sees on coming back. */
export async function home(tab, build, how) {
  await tab.open(build, 'len=500', how);
  return tab.title();
}

/** Press each selector in turn, stepping the page until the next is there. */
export async function presses(tab, name, list) {
  for (const sel of list) {
    if (!(await tab.c.until(`!!document.querySelector(${JSON.stringify(sel)})`, { tries: 200 })))
      return (tab.c.mark(`${name}: ${sel}`, false, `no ${sel}`), false);
    await tab.beats(70);
    if (!(await tab.c.press(name, sel))) return false;
    await tab.beats(10);
  }
  return true;
}

/** A race nobody bots, from the card to its results: its ghost and its telemetry are a player's. */
export async function sideRace(tab, name, how, door) {
  if (!(await home(tab, OLD, how))) return (tab.c.mark(`${name}: the title`, false), false);
  if (!(await presses(tab, name, door))) return false;
  if (!(await tab.c.until(AWAY, { n: 30, tries: 200 }))) return (tab.c.mark(`${name}: the start`, false), false);
  const done = await tab.results();
  tab.c.mark(`${name}: to its results`, done);
  return done;
}

/** Make them all. `take(name)` is called as each stands. */
export async function make(tab, how = {}) {
  const out = {};
  const c = tab.c;
  await tab.restore({});
  for (let i = 0; i < 2; i++) c.mark(`rookie: race ${i + 1}`, await ride(tab, how));
  out.rookie = await tab.store();

  for (let i = 0; i < 8; i++) c.mark(`middle: race ${i + 3}`, await ride(tab, how));
  await edit(tab, merge(EDITS.middle));
  // the garage: a level of each part, the first bike for sale, a paint
  c.mark('middle: the title', await home(tab, OLD, how));
  await presses(tab, 'middle: garage', [
    '#titleinfo .garagego, #title .garagego',
    '#garage [data-k="top"]',
    '#garage [data-k="steer"]',
    '#garage [data-k="hp"]',
    '#garage [data-tab="rides"]',
    '#garage .ride.buy:not([disabled]), #garage .ride:not(.on):not([disabled])',
  ]);
  await sideRace(tab, 'middle: free race', how, ['#titleinfo .morego', '.morepage .freego', '.overlay.subpage .pick']);
  await sideRace(tab, 'middle: daily race', how, ['#titleinfo .dailygo', '.overlay.subpage .dracego']);
  out.middle = await tab.store();

  await edit(tab, merge(EDITS.late));
  c.mark('late: race', await ride(tab, how));
  out.late = await tab.store();

  // back to the factory, by r65's own button and ceremony, then a race of the new career
  c.mark('reborn: the title', await home(tab, OLD, how));
  await presses(tab, 'reborn', [
    '#titleinfo .garagego, #title .garagego',
    '#garage .rbopen',
    '.rebirth .rbgo',
    '.rebirth .rbyes',
    '.rebirth .rbride',
  ]);
  c.mark('reborn: race', await ride(tab, how));
  out.reborn = await tab.store();

  // the store, on the middle save: the till takes the money but will not let the pack be spent, so r65
  // leaves it owed; two doubled races counted today and a bike on trial
  await tab.restore(out.middle);
  const shut = { ...how, spend: false };
  c.mark('paid: the title', await home(tab, OLD, shut));
  await presses(tab, 'paid', ['#titleinfo .storego']);
  for (const id of ['no_ads', 'starter_pack', 'cash_pack_small']) {
    await presses(tab, 'paid', [`.store .buy[data-p="${id}"]`]);
    c.mark(`paid: ${id}`, await c.until(`(localStorage.getItem('test:till') || '').includes('${id}')`));
    await tab.beats(30);
  }
  await edit(
    tab,
    `(s) => ({ ...s, mon: { ...s.mon, trial: ${EDITS.paid.trial}, ads: { day: Math.floor(Date.now() / 86400000), n: { double_cash: 2, launch_double: 1 } } } })`,
  );
  c.mark('paid: race', await ride(tab, shut));
  out.paid = await tab.store();
  return out;
}
