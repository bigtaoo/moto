// The race's best moment, shown again before the results: the race is re-simulated from its replay (the
// same seed and the player's recorded input reproduce it exactly), fast and unseen up to a little before the
// moment, then drawn at half speed from a camera at the roadside. A tap or a key skips it. This is which
// moment, and how long it runs; the playing of it is src/view/highlight.ts (S02). Called src/highlight.ts until §3.3.120.

import type { World } from './sim/world';
import type { SimEvent } from './sim/types';

/** Ticks shown before and after the moment, how fast, and the least a moment must score to be shown. */
export const HIGHLIGHT = { before: 40, after: 35, speed: 0.5, min: 3, perFrame: 400 };

/** The race's best moment so far: the tick and how good it was. */
export class Moments {
  tick = -1;
  score = 0;

  note(e: SimEvent, w: World): void {
    let s = 0;
    if (e.type === 'hit' && e.from === 0 && e.ko) s = 3 + (e.to === w.nemesis ? 2 : 0) + (e.power >= 1 ? 1 : 0);
    else if (e.type === 'land' && e.rider === 0 && e.stomp >= 0) s = 5;
    else if (e.type === 'bowl') s = 4;
    else if (e.type === 'boss') s = 6;
    else if (e.type === 'shove' && e.from === 0) s = e.into === 'car' || e.into === 'wrong' ? 4 : 3;
    else if (e.type === 'crash' && e.rider === 0 && e.cause !== 'ko') s = 3; // a good wipeout is a highlight too
    // the later of two equal moments: the race's end is fresher
    if (s >= this.score && s > 0) {
      this.score = s;
      this.tick = w.tick;
    }
  }
}
