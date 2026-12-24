// §3.3.213: how each of the lab's own ways to race (the hunt, the league, the tower, the rally) ends, once: what the
// departments give the player on the way in, and what is stored, in which order, on the way out. The order is every
// side race's (src/sideRaces.ts): paid, the day marked, stored, then the counts and the departments, which come later.

import { gameNow } from '../../clock';
import { type Save, storeSave } from '../../meta';
import { dayOf } from '../../metrics';
import { labEnd, tallyLater } from '../../raceEnd';
import type { SideCtx } from '../../sideRaces';
import type { World } from '../../sim/world';
import { raceDay } from '../../tomorrow';
import type { Add, RaceKind } from './dept';
import { lab, type LabEnd } from './run';

/** A race is over: `end` has the departments' rows, `home` leaves for the title. How it looks is the page's. */
export type Show<Done> = (done: Done, end: Promise<LabEnd | null>, home: () => void) => void;

/** What the departments give the player now, without the names. */
export const addsNow = (save: Save): Add[] => lab.adds(save, gameNow()).map((a) => a.add);

/** `done` is settled in the save already. `share`: what the race counts for of a cup race, where that is not a side
 *  race's half (src/lab/core/run.ts `shareOf`). */
export function sideOver<Done extends { cash: number }>(
  c: SideCtx,
  kind: RaceKind,
  done: Done,
  e: { w: World; falls: number; share?: number },
  show: Show<Done>,
): void {
  raceDay(c.save, dayOf(gameNow()), 'event');
  storeSave(c.save);
  tallyLater(c.save, e.w, e.falls);
  const end = labEnd(c.save, kind, { ...e, paid: done.cash });
  c.shown();
  show(done, end, c.home);
}
