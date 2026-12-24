// What every race carries of the bounty hunt (G21): next to nothing. The rules are ./hunt.ts; that file comes with
// the hunt's page, puts them here, and is not on the first screen. Whoever makes a hunt (src/lab/hunt/ride.ts)
// imports it, so a world with `hunt` always finds them.

import type { Rider } from './types';
import type * as Rules from './hunt';
import type { World } from './world';

export const hunting: {
  rules?: Pick<typeof Rules, 'huntSetup' | 'huntBlow' | 'huntThink' | 'huntEnd' | 'shrug'>;
} = {};

/** How much of a blow's shove a hunt's boss gives way to: it is back beside the player by their next swing. */
export const GIVE = 0.5;

/** This race's boss of a hunt. */
export const hunted = (w: World, r: Rider): boolean => w.hunt !== undefined && r.id === w.boss;

/** The boss and its crew leave each other alone. */
export const pack = (w: World, a: Rider, b: Rider): boolean => w.hunt !== undefined && !a.isPlayer && !b.isPlayer;
