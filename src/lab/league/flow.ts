// G20: a league race from its page into the race and back. It goes in by the way the rally's stages do (src/free.ts
// `RallyRide`), and is settled and stored in the order every side race is (src/eventRace.ts). The page's own chunk
// brings this in; how it looks is handed in (`Show`).

import { gameNow } from '../../clock';
import { dailyScore } from '../../dailyDay';
import { type Free, freeHook } from '../../free';
import type { Save } from '../../meta';
import { storeSave } from '../../meta';
import { dayOf } from '../../metrics';
import { labEnd, tallyLater } from '../../raceEnd';
import type { SideCtx } from '../../sideRaces';
import type { World } from '../../sim/world';
import { raceDay } from '../../tomorrow';
import type { Add } from '../core/dept';
import { lab, type LabEnd } from '../core/run';
import { meetOf } from './field';
import { leagueOpts } from './ride';
import { type Done, finish } from './rules';
import { leagueOf } from './state';

/** A race is over: `end` has the departments' rows, `home` leaves for the title. */
export type Show = (done: Done, end: Promise<LabEnd | null>, home: () => void) => void;

/** What the departments give the player now, without the names. */
const addsNow = (save: Save): Add[] => lab.adds(save, gameNow()).map((a) => a.add);

function over(c: SideCtx, w: World, falls: number, show: Show): void {
  const { save } = c;
  const now = gameNow();
  const done = finish(save, { div: w.divIndex, place: w.player.place, pts: dailyScore(w, falls).total, now });
  raceDay(save, dayOf(now), 'event');
  storeSave(save);
  tallyLater(save, w, falls);
  const end = labEnd(save, 'league', { w, falls, paid: done.cash });
  c.shown();
  show(done, end, c.home);
}

/** Ride the week's next race. `name` is what the race's pill says. False: the game is elsewhere. */
export function ride(save: Save, on: { name: string; show: Show }): boolean {
  const p = leagueOf(save);
  const f: Free = {
    div: meetOf(p.w, p.g, p.n).div,
    tier: 0,
    stake: 0,
    rally: {
      name: on.name,
      opts: (s, length) => leagueOpts(s, leagueOf(s), addsNow(s), length),
      done: (c, w, falls) => over(c, w, falls, on.show),
      // the same race over: one that was not finished has not been ridden
      again: (c) => c.next('restart'),
    },
  };
  return !!freeHook.go?.(f);
}
