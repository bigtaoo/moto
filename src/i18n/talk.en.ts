// S12 (§3.3.108): what each rival says, in C.ROSTER order: [its habit's big moment, knocking the player
// off, hit by the player]. One file per language, each its own lazy chunk (src/view/talk.ts loads the one
// being read). Every language has the same shape; src/view/talk.test.ts checks it.

/** Seven rivals, three lines each: [moment, KO on the player, hit by the player]. */
export type Lines = readonly (readonly [string, string, string])[];

export const LINES: Lines = [
  ['Mine now.', "Should've braked!", "Hey, that's my lane!"], // Bumper
  ['Wheee!', 'Oops! Sorry! Not sorry!', 'Whoa-whoa-whoa!'], // Wobbles
  ["You'll pay for that!", 'Told you.', 'Ow! Again?!'], // Dent
  ['Thanks for the tow!', 'Stuck to you!', 'Hey, no fair!'], // Sticker
  ['Too close! Too close!', 'Sorry! Sorry!', 'Why me?!'], // Nugget
  ['See you at the finish!', 'Out of my way!', 'Watch the paint!'], // Torque
  ['Ooh, mine!', 'Finders keepers!', 'Hey, I found that!'], // Crumple
];

// S12b (§3.3.110): the new weapons, each ride's knack and what a boss shouts as it winds up its move. Lazy
// with the lines above; the shop, the garage and the race read it through src/view/talk.ts gearText().
import type { BossMove } from '../sim/types';
import type { WeaponKind } from '../sim/config';
import type { OldPerk } from '../sim/ladder';

export type Gear = {
  /** [its name in the shop, called out when it comes to hand] */
  weapon: Record<Exclude<WeaponKind, 'pan' | 'bat' | 'oil'>, readonly [string, string]>;
  /** A rival took the player's weapon off them. */
  took: string;
  /** [the knack's name, one line on it] */
  perk: Record<OldPerk, readonly [string, string]>;
  cue: Record<BossMove, string>;
};

export const GEAR: Gear = {
  weapon: {
    noodle: ['Foam noodle', 'FOAM NOODLE!'],
    chicken: ['Rubber chicken', 'RUBBER CHICKEN!'],
    cone: ['Traffic cone', 'TRAFFIC CONE!'],
    foam: ['Fire extinguisher', 'EXTINGUISHER!'],
    // G17
    plunger: ['Plunger', 'PLUNGER!'],
    baguette: ['Baguette', 'BAGUETTE!'],
    hammer: ['Inflatable hammer', 'INFLATABLE HAMMER!'],
    mop: ['Mop', 'MOP!'],
    sign: ['Road sign', 'ROAD SIGN!'],
  },
  took: '{name} TOOK IT!',
  perk: {
    magnet: ['Long arms', 'Grabs weapons off the road from further away.'],
    two: ['Big basket', 'Carries a second weapon for when the first is gone.'],
    swivel: ['Swivel seat', 'A swing finds riders on either side.'],
    grip: ['Sure tyres', "Oil and slippery patches don't bother it."],
    rocket: ['Turbo flush', 'Haymakers wind up twice as fast.'],
    heavy: ['Cast iron', 'Its blows shove riders much further.'],
  },
  cue: {
    cones: 'Cones, coming through!',
    oil: 'Mind the oil!',
    buggy: 'SECURITY! Over here!',
    ice: 'Ice to meet you!',
    foam: 'Hold still!',
  },
};
