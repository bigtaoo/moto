// The three races beside the career are settled here: the security shift (src/shift.ts), the free race
// (src/free.ts) and the daily challenge (src/dailyRace.ts). None of them moves the cup, so none of them
// goes near src/raceEnd.ts but for its tally (S14); all each one has to do is pay, store the save, send its event and put a
// results card up. Lifted out of main.ts in 3.3.76, which had no room left for a third one.

import { settleShift } from './shift';
import { settleFree, type Free } from './free';
import { settleDailyRace } from './dailyRace';
import { today } from './daily';
import { dailyWrong, submitSane } from './boardGuard';
import { storeSave, type Save } from './meta';
import { labEnd, tallyLater } from './raceEnd';
import * as funnel from './funnel';
import type { Results } from './view/results';
import type { World } from './sim/world';
import { load } from './lazy';
import { raceDay } from './tomorrow';

/** What a side race needs of the app (src/app/director.ts): the save, the card, and the ways out of it. */
export interface SideCtx {
  save: Save;
  /** Open the free-race picker (src/view/scenes.ts); `go` runs with the race picked. */
  pickFree: (go: (f: Free) => void) => void;
  results: Results;
  /** The screen is now the results card. */
  shown: () => void;
  /** Start the next race (`shift` for a security shift). */
  next: (placement: string, shift?: boolean) => void;
  home: () => void;
  /** Take a free race's stake and line it up as the next race. */
  stake: (f: Free) => void;
  /** Security shifts run this session, for the event. */
  shifts: number;
}

/** A free race is over: the stake pays by place, and nothing in the career has moved. */
export function finishFree(c: SideCtx, w: World, f: Free, falls: number): void {
  // T11: an event run is a free race with no stake and a board of its own; settled in its own chunk
  if (f.ev) {
    void load('eventRace', () => import('./eventRace')).then((m) => m?.finishEvent(c, w, f, falls));
    return;
  }
  const r = settleFree(c.save, w, f);
  r.day = raceDay(c.save, today(), 'free'); // S19
  storeSave(c.save);
  tallyLater(c.save, w, falls);
  r.lab = labEnd(c.save, 'free', { w, falls, paid: Math.max(0, r.paid - f.stake) }); // a stake come back is no pay
  funnel.event('free_end', { place: r.place, stake: r.stake, paid: r.paid, div: f.road ?? f.div, tier: f.tier });
  c.shown();
  let gone = false;
  c.results.showFree(r, c.save, {
    again: () => {
      // once: the second tap of a double one, while the cover comes down, would take a second stake
      if (!gone && c.save.cash >= f.stake) {
        gone = true;
        c.stake(f);
        c.next('free_end');
      }
    },
    pick: () =>
      c.pickFree((n) => {
        c.stake(n);
        c.next('free_end');
      }),
    home: c.home,
  });
}

/** A security shift is over: its bounty, then back to the cup or another shift. */
export function finishShift(c: SideCtx, w: World, falls: number): void {
  const r = settleShift(c.save, w);
  r.day = raceDay(c.save, today(), 'shift');
  storeSave(c.save);
  tallyLater(c.save, w, falls);
  r.lab = labEnd(c.save, 'shift', { w, falls, paid: r.earned });
  funnel.event('shift_end', { caught: r.caught, of: r.of, cash: r.earned, n: c.shifts });
  c.shown();
  c.results.showShift(r, c.save, {
    again: () => c.next('shift_end'),
    shift: () => c.next('shift_end', true),
    home: c.home,
  });
}

/** Today's challenge is over: one score, today's best kept, and the first run of the day paid. */
export function finishDaily(c: SideCtx, w: World, falls: number): void {
  const r = settleDailyRace(c.save, w, falls, today());
  r.day = raceDay(c.save, today(), 'daily');
  storeSave(c.save);
  tallyLater(c.save, w, falls);
  r.lab = labEnd(c.save, 'daily', { w, falls, paid: r.paid });
  funnel.event('drace_end', { score: r.score.total, place: r.score.place, best: r.best, runs: r.runs, paid: r.paid });
  submitSane('daily_points', r.pts, dailyWrong(c.save, r.score.total, today())); // every day's best added up
  c.shown();
  c.results.showDailyRace(r, c.save, { again: () => c.next('drace_end'), home: c.home });
}
