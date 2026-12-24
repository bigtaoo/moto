// G19: a floor from its page into the race and back: what the race is given (src/free.ts `RallyRide`), the counter it
// feeds, and what is settled and stored when it is over, in the order every side race does it (src/eventRace.ts).
// The page's own chunk brings this in, so nothing of the tower is on the first screen.

import { gameNow } from '../../clock';
import { type Free, freeHook } from '../../free';
import { type Save, storeSave } from '../../meta';
import { dayOf } from '../../metrics';
import { labEnd, tallyLater } from '../../raceEnd';
import type { SideCtx } from '../../sideRaces';
import type { World } from '../../sim/world';
import { raceDay } from '../../tomorrow';
import { weekOf } from '../../weekly';
import type { Add } from '../core/dept';
import { lab, type LabEnd } from '../core/run';
import { type Floor, floorOf } from './floors';
import { newTally, note, sofar, type Tally } from './judge';
import { floorOpts } from './ride';
import { canRide, type Done, finish } from './rules';
import { towerOf } from './run';
import { PART } from './table';

/** A floor is over: `end` has the departments' rows, `home` leaves for the title. */
export type Show = (done: Done, end: Promise<LabEnd | null>, home: () => void) => void;

const addsNow = (save: Save): Add[] => lab.adds(save, gameNow()).map((a) => a.add);

/** Ride floor `no`. `name` and `rule` are the race's plate: the floor with how far its condition is, and what it is.
 *  False: it is not open, or the game is elsewhere. */
export function ride(
  save: Save,
  no: number,
  on: { name: (f: Floor, n: number) => string; rule: (f: Floor) => string; show: Show },
): boolean {
  const week = weekOf(gameNow());
  if (!canRide(towerOf(save), no, week)) return false;
  const floor = floorOf(no, week);
  // a race's counter; none once it is settled, so nothing is settled twice
  let tally: Tally | null = null;
  const over = (c: SideCtx, w: World, falls: number): void => {
    const done = tally && finish(c.save, { no, week, tally, place: w.player.place });
    tally = null;
    if (!done) return c.home(); // the save has no such floor: another tab's
    raceDay(c.save, dayOf(gameNow()), 'event');
    storeSave(c.save);
    tallyLater(c.save, w, falls);
    const end = labEnd(c.save, 'tower', { w, falls, paid: done.cash, share: PART });
    c.shown();
    on.show(done, end, c.home);
  };
  const f: Free = {
    div: floor.div,
    tier: floor.tier,
    stake: 0,
    rally: {
      get name() {
        return on.name(floor, tally ? sofar(floor, tally, 0) : 0);
      },
      get rule() {
        return on.rule(floor);
      },
      opts(s, length) {
        tally = newTally();
        return floorOpts(s, floor, addsNow(s), length);
      },
      note(e, w) {
        if (!tally) return false;
        const was = sofar(floor, tally, 0);
        note(tally, e, w);
        return sofar(floor, tally, 0) !== was;
      },
      done: over,
      again(c) {
        // left half way: it cost nothing, and the race begins anew with a new counter
        if (tally) c.next('restart');
      },
    },
  };
  return !!freeHook.go?.(f);
}
