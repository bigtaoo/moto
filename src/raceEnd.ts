// A cup race is over: pay it into the save (the race, the day's challenges, achievements, the leaderboard)
// and put together what the results screen shows. The screen and its ads are main.ts'.

import type { World } from './sim/world';
import { stuntPay } from './sim/flair';
import type { Save } from './meta';
import { storeSave } from './meta';
import type { ProfCount } from './raceTally';
import { cupGoal, goalText, purseUp, riderName } from './cup';
import { settleRace } from './career';
import { riderLabel, stageLabel, stageName, tierName } from './names';
import { dailyFor, scoreDaily, today } from './daily';
import { afterRace, dayMult } from './rewards';
import { counted } from './shopping';
import { newsOf, shelf } from './unlocks';
import { submitSane, takedownsWrong } from './boardGuard';
import type { RaceResult } from './view/results';
import * as platform from './platform';
import * as funnel from './funnel';
import * as tele from './telemetry';
import { cold, load } from './lazy';
import { frameOf } from './rebirthGifts';
import { doubleLeft } from './adCap';
import { raceDay } from './tomorrow';
import { gameNow, raced } from './clock';
import { DEPT_AT } from './opens';
import type { RaceKind } from './lab/core/dept';
import type { Ended, LabEnd } from './lab/core/run';

/**
 * What a race counts beyond its pay -- the profile (S11, cup races: `prof`), the week, the book and S14's
 * achievements (src/raceTally.ts) -- from its own chunk.
 */
const tally = async (save: Save, w: World, falls: number, prof?: ProfCount): Promise<void> => {
  const m = await load('raceTally', () => import('./raceTally'), { loud: false });
  m?.tallyRace(save, w, falls, prof);
};

/** §3.3.216: the save of a race paid and not stored yet. */
let owed: Save | null = null;
const store = (): void => {
  if (owed) storeSave(owed);
  owed = null;
};
if (typeof window !== 'undefined') window.addEventListener('pagehide', store);
let owing: Promise<unknown> = Promise.resolve();
/** §3.3.261: once the last race is stored with all of its counts (a page about to stop writing, src/pen.ts). */
export const paidUp = (): Promise<unknown> => owing;
/** The longest the pay waits for the counts, whose chunks are there by the flag but for a bad network, ms. */
const OWED_MS = 1000;

/**
 * Every kind of race, once it is paid: the counts and the lab's departments, then the save, stored once with all of
 * it in (§3.3.216; each of the three stored it before). A page that goes first stores the pay on its way out.
 * Resolves to `labEnd`'s.
 */
export function raceOver(save: Save, kind: RaceKind, e: Ended, prof?: ProfCount): Promise<LabEnd | null> {
  owed = save;
  const end = labEnd(save, kind, e);
  const late = setTimeout(store, OWED_MS);
  owing = Promise.allSettled([end, e.w && tally(save, e.w, e.falls, prof)]).then(() => {
    clearTimeout(late);
    owed = save;
    store();
  });
  return end;
}

/** X02: whether anything of the lab is open to this save, so that a race has something to settle there: its first
 *  door opens with race 2, and a new player's first race fetches none of it. */
export const labCounts = (save: Save): boolean => save.races >= (DEPT_AT.box ?? 0);

/**
 * G01: the crash lab's settlement, its departments in registry order (src/lab/core/run.ts), after the race
 * has been paid. Null: nothing to settle; the race itself is settled either way. X02: with the lab's code not in, the
 * race has paid its base and no more, once and for all, and the card says so (`base`, src/view/labBits.ts).
 */
export async function labEnd(save: Save, kind: RaceKind, e: Ended): Promise<LabEnd | null> {
  const now = gameNow();
  raced(); // §3.3.206: one more day the clock may come to
  if (!labCounts(save)) return null;
  cold.delete('lab'); // the rest after a failure is not worth a race's pay
  const m = await load('lab', () => import('./lab/core/run'), { loud: false });
  return m ? m.lab.settle(save, kind, e, now) : { base: true, notes: [] };
}

/** `falls`: times the player came off this race. */
export function settleWorld(save: Save, w: World, falls: number, bare?: boolean): RaceResult {
  const place = w.player.place;
  const before = shelf(save);
  const extra = purseUp(save.cup, w);
  // the teammate (Rider.ally) needs no zeroing: it never places and never trades blows with the player
  const of = (f: (r: (typeof w.riders)[number]) => number) => w.riders.map((r) => (r.thug ? 0 : f(r)));
  const s = settleRace(save, {
    place,
    kos: w.kos,
    grudgeKos: w.grudgeKos,
    shoves: w.shoves,
    nearPay: w.flair.nearPay,
    chainPay: w.flair.chainPay,
    stuntPay: stuntPay(w.flair),
    mutator: extra,
    bare,
    fines: w.fines,
    grudges: [...w.grudges],
    places: of((r) => r.place),
    koPlayer: of((r) => r.koPlayer),
    koByPlayer: of((r) => r.koByPlayer),
  });
  // the day's challenges and first win, paid at the division the race was run in
  save.daily = dailyFor(save.daily, today());
  const daily = scoreDaily(
    save.daily,
    { place, kos: w.kos, shoves: w.shoves, near: w.flair.near, chain: w.flair.best, grudge: w.grudgeKos + w.revenge },
    dayMult(w.div.prize),
  );
  save.cash += daily.cash + daily.firstWin;
  const ach = afterRace(save, { place, falls, kos: w.kos, near: w.flair.near, chain: w.flair.best });
  submitSane('takedowns', save.life.kos, takedownsWrong(save, w.kos));
  const day = raceDay(save, today(), 'cup'); // S19: the day's races and tomorrow's gift
  const paid = s.earned + daily.cash + daily.firstWin;
  const prof = { place, div: w.divIndex, ride: save.garage.cur, chain: w.flair.best, places: of((r) => r.place) };
  const lab = raceOver(save, 'cup', { w, falls, paid }, prof);
  funnel.raceDone(place);
  tele.raceEnd(s);
  for (const kind of daily.done) funnel.event('daily_done', { kind, done: daily.rows.filter((r) => r.done).length });
  if (daily.firstWin) funnel.event('first_win', { cash: daily.firstWin });
  counted(save, ach);
  const table = s.table.map((r) => ({ name: riderName(r.id), pts: r.pts, rank: r.rank, me: r.id === 0 }));
  const res: RaceResult = {
    place,
    total: w.racers,
    prize: s.prize,
    kos: w.kos,
    koBonus: s.koBonus,
    grudgeKos: w.grudgeKos,
    grudgeBonus: s.grudgeBonus,
    shoves: w.shoves,
    shoveBonus: s.shoveBonus,
    flair: { ...w.flair },
    fines: s.fines,
    earned: s.earned,
    show: s.show,
    time: w.time,
    grudges: save.grudges.map((id) => riderLabel(w.riders[id].name)),
    league: {
      div: stageLabel(w.div, w.divIndex),
      race: s.cupRace,
      races: s.cupOf,
      table,
      end: s.end,
      goal: s.end ? undefined : goalOf(save),
      next: stageName(save.div, save.tier, save.endless, save.reborn),
      season: tierName(save.tier),
      plate: (save.pit.plate ?? 0) > today(),
      frame: frameOf(save.reborn),
    },
    feud: { out: s.feud, nemesis: save.feud.nemesis, name: riderName },
    daily,
    ach,
    news: newsOf(save, before),
    mutator: extra ? w.mutator : null,
    pit: s.pit,
    // T13: and only while today's cap on it is not spent (src/adCap.ts)
    double: s.earned > 0 && platform.rewardedReady('double_cash') && doubleLeft(save, 'double_cash') ? s.earned : 0,
    doubled: false,
    day,
    lab,
  };
  if (res.double) tele.adOffer('double_cash');
  return res;
}

/** The running cup's goal line, if it has one yet. */
function goalOf(save: Save): string | undefined {
  const g = cupGoal(save.cup, save.div, save.gate);
  return g ? goalText(g) : undefined;
}
