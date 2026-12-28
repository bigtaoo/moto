// §3.3.266: the five saves of the web page's players, each written by the real 39cd92a7 (the web page before the
// third round) in a real browser. Nobody's own save is in here. `opening` is ridden from nothing. Where a career would
// take weeks to ride, the old version's own growth model says what a player of so many hours has
// (scripts/ui_audit/lives.ts there), that is laid over a save the old version wrote, EDITS on top of it, and the old
// version then opens every department, does some shopping and rides on it, so that it has read, checked and written
// all that is kept.

import { execFileSync } from 'node:child_process';
import { OLD } from './tab.mjs';
import { edit, home, presses, sideRace } from './saves.mjs';
import { race, visit } from './cross.mjs';
import { into, tour } from './web.mjs';

/** The hours a player of each has behind them (an hour a day), and what is set by hand besides. */
export const HOURS = { middle: 13, upper: 50, legend: 200 };
export const EDITS = {
  middle: {
    cash: 60_000,
    show: 2_500,
    carry: 'bat',
    lang: 'de',
    musicVol: 0.4,
    hapticsOff: true,
  },
  // two of the spare days are gone before the clock is touched below
  upper: {
    cash: 900_000,
    show: 9_000,
    clockLeft: 5,
    dpts: 640,
    launchBest: 210,
    pit: { insure: true },
  },
  legend: {
    cash: 40_000_000,
    show: 30_000,
    carry: 'hammer',
    calm: true,
    grudges: [2, 5],
  },
};
const TOP = `[...document.querySelectorAll('.overlay')].at(-1)`;

/** The old version's own model of those lives. */
const lives = (dir) => {
  const all = Object.values(HOURS).map(String);
  const run = (h) =>
    execFileSync(`npx tsx scripts/ui_audit/lives.ts ${h}`, {
      cwd: dir,
      shell: true,
      maxBuffer: 1 << 26,
    });
  const byHour = JSON.parse(run(all.join(' ')));
  return Object.fromEntries(Object.entries(HOURS).map(([name, h]) => [name, byHour[h] ?? byHour[String(h)]]));
};

/** The life laid over the save there is; the crates are shut, for the old version to open one itself. */
const over = (life, more) => {
  const { out: _, ...box } = life.lab.box;
  const l = { ...life, ...more, lab: { ...life.lab, box } };
  return `(s) => { const l = ${JSON.stringify(l)}; return { ...s, ...l, lab: { ...s.lab, ...l.lab, core: { ...s.lab.core, ...l.lab.core, played: s.lab.core.played } } }; }`;
};

/** Press in the page on top; `sel` has to be there. */
async function tap(tab, name, sel) {
  const ok =
    (await tab.c.until(`!!${TOP}?.querySelector(${JSON.stringify(sel)})`, {
      tries: 100,
    })) && (await tab.c.click(sel, TOP));
  tab.c.mark(`${name}: ${sel}`, !!ok);
  await tab.beats(30);
}

/** A look at the bench: the crate is opened, and nothing of it is taken. */
async function openCrate(tab, name, how) {
  tab.c.mark(`${name}: the test bay`, await into(tab, OLD, 'box', how));
  await tab.c.until(`!!${TOP}?.querySelector('[data-pick]')`);
  await tab.beats(30);
  const { out } = (await tab.save()).lab.box;
  tab.c.mark(`${name}: a crate stands open`, !!out, JSON.stringify(out));
}

async function shop(tab, name, how, stalls) {
  tab.c.mark(`${name}: the market`, await into(tab, OLD, 'market', how));
  for (const i of stalls) {
    await tap(tab, `${name}: stall ${i}`, `.mkbuy[data-i="${i}"]`);
    // dear things ask twice
    if (await tab.c.click(`.mkbuy[data-i="${i}"]`, TOP)) await tab.beats(30);
  }
  const { sold } = (await tab.save()).lab.market;
  tab.c.mark(
    `${name}: ${stalls.length} stalls sold`,
    stalls.every((i) => sold.includes(i)),
    JSON.stringify(sold),
  );
}

/** Make them all. `dir`: the old version's sources. */
export async function make(tab, dir, how = {}) {
  const out = {};
  const { c } = tab;
  const life = lives(dir);
  const ride = async (name) => c.mark(`${name}: a race`, (await race(tab, OLD, how)).there);
  await tab.restore({});
  for (let i = 0; i < 5; i++) await ride('opening');
  await openCrate(tab, 'opening', how);
  await ride('opening');
  out.opening = await tab.store();

  await edit(tab, over(life.middle, EDITS.middle));
  await ride('middle');
  await tour(tab, OLD, how);
  c.mark('middle: the title', await home(tab, OLD, how));
  await presses(tab, 'middle: garage', ['#titleinfo .garagego, #title .garagego', '#garage [data-k="hp"]']);
  await sideRace(tab, 'middle: free race', how, ['#titleinfo .morego', '.morepage .freego', '.overlay.subpage .pick']);
  await sideRace(tab, 'middle: daily race', how, ['#titleinfo .dailygo', '.overlay.subpage .dracego']);
  await openCrate(tab, 'middle', how);
  await visit(tab, OLD, how);
  out.middle = await tab.store();

  await edit(tab, over(life.upper, EDITS.upper));
  await ride('upper');
  // the device's clock two days ahead, a look at the game, and back: the game's holds at the later day (src/clock.ts)
  await visit(tab, OLD, { ...how, shift: 2 * 86_400_000 });
  await tour(tab, OLD, how);
  await shop(tab, 'upper', how, [0, 1, 3]);
  await ride('upper');
  await openCrate(tab, 'upper', how);
  await visit(tab, OLD, how);
  out.upper = await tab.store();

  await tab.restore(out.middle);
  await edit(tab, over(life.legend, EDITS.legend));
  await ride('legend');
  await tour(tab, OLD, how);
  await shop(tab, 'legend', how, [0, 2]);
  await ride('legend');
  await openCrate(tab, 'legend', how);
  await visit(tab, OLD, how);
  out.legend = await tab.store();

  // the store, as for r65: the till takes the money and lets no pack be spent, so one stays owed
  await tab.restore(out.middle);
  const shut = { ...how, spend: false };
  c.mark('paid: the title', await home(tab, OLD, shut));
  await presses(tab, 'paid', ['#titleinfo .storego']);
  for (const id of ['no_ads', 'starter_pack', 'cash_pack_small']) {
    await presses(tab, 'paid', [`.store .buy[data-p="${id}"]`]);
    c.mark(`paid: ${id}`, await c.until(`(localStorage.getItem('test:till') || '').includes('${id}')`));
    await tab.beats(30);
  }
  c.mark('paid: a race', (await race(tab, OLD, shut)).there);
  await visit(tab, OLD, shut);
  out.paid = await tab.store();
  return out;
}
