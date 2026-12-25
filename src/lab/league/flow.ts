// G20: a league race from its page into the race and back. It goes in by the way the rally's stages do (src/free.ts
// `RallyRide`), and is settled and stored in the order every side race is (src/eventRace.ts). The page's own chunk
// brings this in; how it looks is handed in (`Show`).

import { gameNow, holding } from '../../clock';
import { dailyScore } from '../../dailyDay';
import type { Free } from '../../free';
import type { Save } from '../../meta';
import type { SideCtx } from '../../sideRaces';
import type { World } from '../../sim/world';
import { weekOf } from '../../weekly';
import { depart } from '../core/depart';
import { addsNow, type Show, sideOver } from '../core/sideEnd';
import { type Dummy, fieldOf, meetOf } from './field';
import { leagueOpts } from './ride';
import { type Done, finish, turn } from './rules';
import { leagueOf } from './state';

/** The week and the group a race set out in, and whether the clock was held then. */
interface Out {
  w: number;
  g: number;
  held: boolean;
}

/** X04: a race run while the clock is held (src/clock.ts) is what lets it go on, so it counts for the week it really
 *  is, and the one gone by is settled before it. */
function over(c: SideCtx, w: World, falls: number, { held, ...out }: Out, show: Show<Done>): void {
  const { save } = c;
  const pts = dailyScore(w, falls).total;
  const now = held ? Date.now() : gameNow();
  if (held) out.w = Math.max(out.w, weekOf(now));
  const done = finish(save, { ...out, div: w.divIndex, place: w.player.place, pts, now });
  sideOver(c, 'league', done, { w, falls }, show);
}

/** Ride the week's next race. `name` is what the race's pill says, `who` a dummy's name for its tag. False: the game is elsewhere. */
export function ride(save: Save, on: { name: string; who: (d: Dummy) => string; show: Show<Done> }): boolean {
  turn(save, gameNow()); // the page may have stood open over the turn of the week (§3.3.215)
  const p = leagueOf(save);
  const out: Out = { w: p.w, g: p.g, held: holding() }; // it counts for this week, whenever it ends
  const meet = meetOf(p.w, p.g, p.n);
  const all = fieldOf(p.w, p.g);
  const f: Free = {
    div: meet.div,
    tier: 0,
    stake: 0,
    rally: {
      name: on.name,
      foes: meet.foes.map((i) => on.who(all[i])),
      opts: (s, length) => leagueOpts(s, leagueOf(s), addsNow(s), length),
      done: (c, w, falls) => over(c, w, falls, out, on.show),
      // the same race over: one that was not finished has not been ridden
      again: (c) => c.next('restart'),
    },
  };
  return depart('league', f);
}
