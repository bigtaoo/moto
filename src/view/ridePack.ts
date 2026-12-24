// The licence classes' rides (G17) are a chunk of their own (newRides.ts), fetched the first time one has to be
// drawn: in the garage, under a rival, in a replay. Until it is here the scooter stands in. This file is in the
// first screen's bundle, so it is kept to this.

import { load } from '../lazy';
import { SEASON_RIDES } from '../sim/ladder';

type Pack = typeof import('./newRides');
let mod: Pack | null = null;
let wait: Promise<void> | null = null;
const told: (() => void)[] = [];

/** The models, or null until they have loaded; asking starts the fetch. */
export function ridePack(): Pack | null {
  if (!mod && !wait)
    wait = load('rides', () => import('./newRides'), { loud: false }).then((m) => {
      // offline: asked for again, but not every frame
      if (!m) return void setTimeout(() => (wait = null), 10_000);
      mod = m;
      for (const f of told.splice(0)) f();
    });
  return mod;
}

/** The ride number that can be drawn now: `v`, or the scooter while its model is on the way. */
export const drawn = (v: number): number => (v < SEASON_RIDES || ridePack() ? v : 0);

/** Calls `f` once the models are here (never, if they are already). */
export function whenRides(f: () => void): void {
  if (!mod) told.push(f);
}
