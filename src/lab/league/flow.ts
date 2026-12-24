// G20: a league race from its page into the race and back. It goes in by the way the rally's stages do (src/free.ts
// `RallyRide`), and is settled and stored in the order every side race is (src/eventRace.ts). The page's own chunk
// brings this in; how it looks is handed in (`Show`).

import { gameNow } from '../../clock';
import { dailyScore } from '../../dailyDay';
import type { Free } from '../../free';
import type { Save } from '../../meta';
import type { SideCtx } from '../../sideRaces';
import type { World } from '../../sim/world';
import { depart } from '../core/depart';
import { addsNow, type Show, sideOver } from '../core/sideEnd';
import { type Dummy, fieldOf, meetOf } from './field';
import { leagueOpts } from './ride';
import { type Done, finish, turn } from './rules';
import { leagueOf } from './state';

function over(c: SideCtx, w: World, falls: number, week: number, show: Show<Done>): void {
  const { save } = c;
  const pts = dailyScore(w, falls).total;
  const done = finish(save, { w: week, div: w.divIndex, place: w.player.place, pts, now: gameNow() });
  sideOver(c, 'league', done, { w, falls }, show);
}

/** Ride the week's next race. `name` is what the race's pill says, `who` a dummy's name for its tag. False: the game is elsewhere. */
export function ride(save: Save, on: { name: string; who: (d: Dummy) => string; show: Show<Done> }): boolean {
  turn(save, gameNow()); // the page may have stood open over the turn of the week (§3.3.215)
  const p = leagueOf(save);
  const week = p.w; // it counts for this one, whenever it ends
  const meet = meetOf(week, p.g, p.n);
  const all = fieldOf(p.w, p.g);
  const f: Free = {
    div: meet.div,
    tier: 0,
    stake: 0,
    rally: {
      name: on.name,
      foes: meet.foes.map((i) => on.who(all[i])),
      opts: (s, length) => leagueOpts(s, leagueOf(s), addsNow(s), length),
      done: (c, w, falls) => over(c, w, falls, week, on.show),
      // the same race over: one that was not finished has not been ridden
      again: (c) => c.next('restart'),
    },
  };
  return depart('league', f);
}
