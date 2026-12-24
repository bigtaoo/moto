// T16 (§3.3.141): whose race the picture is drawn for. In single player it is rider 0, as it always was; in a
// multiplayer race every human is `isPlayer` (src/sim/seats.ts), so the camera, the HUD, the sounds and the
// feedback follow the local seat's rider, `seatRider(w, seat).id`, set by src/app/race.ts before the race's
// view is made. Never `w.player` in the view: that is seat 0's rider, someone else's on most screens.

import { tl } from '../i18n/late';
import { riderLabel } from '../names';
import type { Rider } from '../sim/types';
import type { World } from '../sim/world';

let id = 0;
/** T17: the other humans' anonymous handles by rider id ("Rider 4821"), empty in single player. */
const handles = new Map<number, number>();
/** G20: what the rivals of this race go by when they are not the road's own, by rider id less one. */
let foes: readonly string[] = [];

/**
 * The local rider's id for the race about to be drawn: 0 in single player. `others`: T17, the other humans'
 * handles by rider id, from the relay's start (src/app/race.ts buildNet). `named`: G20, the rivals' names.
 */
export function setMe(rider: number, others?: ReadonlyMap<number, number>, named: readonly string[] = []): void {
  id = rider;
  foes = named;
  handles.clear();
  if (others) for (const [k, v] of others) if (k !== rider) handles.set(k, v);
}

/** The local rider's id. */
export const me = (): number => id;

/** The local rider in `w`. */
export const mine = (w: World): Rider => w.riders[id];

/** T17: rider `rider`'s handle when it is another human's, else undefined. */
export const handleOf = (rider: number): number | undefined => handles.get(rider);

/** T17: a rider's name for the screen: another human's handle ("Rider 4821"), or this race's, or the sim's (src/names.ts). */
export const nameOf = (r: Rider): string => {
  const h = handles.get(r.id);
  return h === undefined ? (foes[r.id - 1] ?? riderLabel(r.name)) : tl('mpRider', { n: String(h) });
};
