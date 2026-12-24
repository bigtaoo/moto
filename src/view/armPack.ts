// The licence classes' weapons (G17) are a chunk of their own (newArms.ts), fetched the first time one has to be
// drawn: in a hand, on the road, on a card. Until it is here a bat stands in. This file goes in the rivals' chunk
// with ./gear, which asks it.

import { load } from '../lazy';

type Pack = typeof import('./newArms');
let mod: Pack | null = null;
let wait: Promise<void> | null = null;
const told: (() => void)[] = [];

/** The chunk if it is here; asking does not fetch it. */
export const armsHere = (): Pack | null => mod;

/** The models, or null until they have loaded; asking starts the fetch. */
export function armPack(): Pack | null {
  if (!mod && !wait)
    wait = load('arms', () => import('./newArms'), { loud: false }).then((m) => {
      // offline: asked for again, but not every frame
      if (!m) return void setTimeout(() => (wait = null), 10_000);
      mod = m;
      for (const f of told.splice(0)) f();
    });
  return mod;
}

/** Calls `f` once the models are here (never, if they are already). */
export function whenArms(f: () => void): void {
  if (!mod && !told.includes(f)) told.push(f);
}
