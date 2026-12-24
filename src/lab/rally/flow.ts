// G12: a stage from its page into the race and back: what the race is given (src/free.ts `RallyRide`), and what is
// settled and stored when it is over, in the order every side race does it (src/eventRace.ts). The page's own chunk
// brings this in, so nothing of the rally is on the first screen; how it looks is handed in (`Show`).

import { dailyScore } from '../../dailyDay';
import { type Free, freeHook } from '../../free';
import { storeSave, type Save } from '../../meta';
import { dayOf } from '../../metrics';
import { labEnd, tallyLater } from '../../raceEnd';
import type { SideCtx } from '../../sideRaces';
import type { World } from '../../sim/world';
import { raceDay } from '../../tomorrow';
import { gameNow } from '../../clock';
import { lab, type LabEnd } from '../core/run';
import type { Add } from '../core/dept';
import { stageOpts } from './ride';
import { routeOf } from './route';
import { comeBack, type Done, finish, setOff } from './rules';
import { dry, rallyOf } from './run';
import { PART } from './table';

/** A stage is over: `end` has the departments' rows, `home` leaves for the title. */
export type Show = (done: Done, end: Promise<LabEnd | null>, home: () => void) => void;

/** What the departments give the player now, without the names. */
export const addsNow = (save: Save): Add[] => lab.adds(save, gameNow()).map((a) => a.add);

function over(c: SideCtx, w: World, falls: number, show: Show): void {
  const { save } = c;
  const done = finish(save, { place: w.player.place, falls, pts: dailyScore(w, falls).total });
  if (!done) return c.home(); // the save has no such run: another tab's
  raceDay(save, dayOf(gameNow()), 'event');
  storeSave(save);
  tallyLater(save, w, falls);
  const end = labEnd(save, 'rally', { w, falls, paid: done.cash, share: PART });
  c.shown();
  show(done, end, c.home);
}

/** The pause menu's restart: the stage has been left, and is ridden again if there is a slip for it. */
function anew(c: SideCtx, dried: () => void): void {
  const { save } = c;
  const { run } = rallyOf(save);
  comeBack(save);
  if (run && !dry(run) && setOff(save)) {
    storeSave(save);
    return c.next('restart');
  }
  storeSave(save);
  c.home();
  dried();
}

/** Ride the run's next stage. `name` is what the race's pill says, asked for when it is drawn; `dried`: a restart
 *  took the last slip, and the title is back. False: there is none to ride, or the game is elsewhere. */
export function ride(save: Save, on: { name: () => string; show: Show; dried: () => void }): boolean {
  const { run } = rallyOf(save);
  if (!run || !setOff(save)) return false;
  let built = false;
  const f: Free = {
    div: routeOf(run.w, run.lv)[run.at].div,
    tier: 0,
    stake: 0,
    rally: {
      get name() {
        return on.name();
      },
      opts(s, length) {
        built = true;
        const r = rallyOf(s).run;
        // the run went away under the race (another tab): the stage is still ridden, and pays nothing
        return stageOpts(s, r ?? run, addsNow(s), length);
      },
      done: (c, w, falls) => over(c, w, falls, on.show),
      again(c) {
        // two taps on restart leave the stage once
        if (!built) return;
        built = false;
        anew(c, on.dried);
      },
    },
  };
  if (freeHook.go?.(f)) return true;
  run.on = false;
  return false;
}
