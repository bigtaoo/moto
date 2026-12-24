// G14: the medals of the roads. The game settles a cup before the lab hears of its last race, and the points
// are gone by then, so the room keeps the table as it stood with one race to go and adds that race itself, with
// the cup's own functions (src/cup.ts).

import { newCup, scoreRace, standings } from '../../cup';
import type { Save } from '../../meta';
import { PROMOTE } from '../../sim/ladder';
import type { Finish, LabSave } from '../core/dept';
import { classOf } from '../core/price';
import { lastRace, medalAt, type Room } from './room';
import { CLEAN, MEDALS, ROADS } from './table';

export interface Medal {
  cls: number;
  div: number;
  /** 1 a podium, 2 the cup, 3 the cup in a clean last race. */
  n: number;
}

/** Hang it if it is better than what hangs there. */
export function hang(r: Room, m: Medal): Medal | null {
  const at = medalAt(m.cls, m.div);
  if (m.n <= (r.medals[at] ?? 0)) return null;
  r.medals[at] = Math.min(MEDALS, m.n);
  return m;
}

/** The medal a race of the cup brought, and the table kept for the next. */
export function cupMedal(save: LabSave, r: Room, f: Finish): Medal | null {
  const w = f.w;
  if (f.kind !== 'cup' || !w) return null;
  const was = r.last;
  const title = save.titles > r.titles;
  r.last = lastRace(save);
  r.titles = save.titles;
  if (save.cup.race > 0) return null;
  const div = w.divIndex;
  if (!was || was.div !== div)
    // the table is not known (a skipped cup, a room opened just now): going up says at least top three
    return title || save.div > div ? hang(r, { cls: classOf(save as Save), div, n: 1 }) : null;
  const cup = { ...newCup(was.of), race: was.of - 1, pts: [...was.pts] };
  scoreRace(
    cup,
    w.riders.map((x) => (x.thug ? 0 : x.place)),
  );
  const rank = standings(cup).find((s) => s.id === 0)?.rank ?? 0;
  if (!rank || rank > PROMOTE) return null;
  // a second podium in a row at a season's last road is a title too, and the game says "champion"
  const won = rank === 1 || title;
  return hang(r, { cls: was.cls, div, n: won ? (f.falls <= CLEAN ? 3 : 2) : 1 });
}

/** What an old career is known to have won: every road it has gone past was a podium, and a season's end a title.
 *  How often it fell is on no record, so the third medal is never given back. */
export function backMedals(save: LabSave, r: Room): void {
  const now = classOf(save as Save);
  const last = ROADS - 1;
  for (let cls = 0; cls <= now; cls++) {
    // only a finished career can be rebuilt
    const full = cls < now || save.tier > 0 || save.endless > 0 || save.reborn > now;
    for (let div = 0; div < ROADS; div++) {
      if (full) hang(r, { cls, div, n: div === last ? 2 : 1 });
      else if (div < Math.max(save.div, save.reach) || (div === last && save.gate > 0)) hang(r, { cls, div, n: 1 });
    }
  }
}
