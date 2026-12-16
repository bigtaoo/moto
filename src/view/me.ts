// T16 (§3.3.141): whose race the picture is drawn for. In single player it is rider 0, as it always was; in a
// multiplayer race every human is `isPlayer` (src/sim/seats.ts), so the camera, the HUD, the sounds and the
// feedback follow the local seat's rider, `seatRider(w, seat).id`, set by src/app/race.ts before the race's
// view is made. Never `w.player` in the view: that is seat 0's rider, someone else's on most screens.

import type { Rider } from '../sim/types';
import type { World } from '../sim/world';

let id = 0;

/** The local rider's id for the race about to be drawn: 0 in single player. */
export function setMe(rider: number): void {
  id = rider;
}

/** The local rider's id. */
export const me = (): number => id;

/** The local rider in `w`. */
export const mine = (w: World): Rider => w.riders[id];
