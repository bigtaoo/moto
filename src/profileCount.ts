// The profile's count of one finished cup race (S11), in its own chunk: src/raceEnd.ts loads it when the race
// pays out, so the first screen carries only the record's shape (src/profile.ts).

import type { Prof } from './profile';

/** One finished cup race. `places`: each rider id's finishing place (0: did not finish; thugs 0). */
export function countRace(
  p: Prof,
  r: { place: number; div: number; ride: number; chain: number; places: number[] },
): void {
  p.chain = Math.max(p.chain, r.chain);
  if (r.place > 0 && r.div >= 0 && r.div < p.place.length)
    p.place[r.div] = p.place[r.div] ? Math.min(p.place[r.div], r.place) : r.place;
  if (r.ride >= 0 && r.ride < p.rode.length) p.rode[r.ride]++;
  const me = r.place || 99;
  for (let id = 1; id < p.ahead.length; id++) {
    const them = r.places[id];
    if (them === undefined) continue;
    if (me < (them || 99)) p.ahead[id]++;
    else if (them) p.behind[id]++;
  }
}
