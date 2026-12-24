// G12: the mods a run picks up, one after each stage, out of three. Everything they do the race knows already: the
// numbers of the lab's block, a ride's perk, a weapon in the hand, the teammate, the week's rules. The save keeps
// a mod's place in this list, so new ones go at the end and none is ever taken out.

import type { WeaponKind } from '../../sim/config';
import type { Mutator } from '../../sim/fun';
import type { Perk } from '../../sim/ladder';
import type { Add } from '../core/dept';

/** The three kinds; an offer has one of each, so it is a choice between things and not between sizes. */
export type Kind = 'stat' | 'kit' | 'wild';

/** What a mod does once, when it is picked. */
export type Deed = 'tape' | 'slip' | 'crate';

export interface Mod {
  id: string;
  kind: Kind;
  /** Permille. Attack and defence, the teammate's too, are of what the player has, or a mod would be worth
   *  nothing by the third class; the others are added, as a department's are. */
  add?: Add;
  weapon?: WeaponKind;
  /** The teammate rides along. */
  mate?: boolean;
  /** A rule on the next stage only, which pays double. */
  curse?: Mutator;
  /** The stages after it pay this much more, permille. */
  purse?: number;
  deed?: Deed;
}

const stat = (id: string, add: Add): Mod => ({ id, kind: 'stat', add });
const wild = (id: string, m: Omit<Mod, 'id' | 'kind'>): Mod => ({ id, kind: 'wild', ...m });
const knack = (perk2: Perk): Mod => ({ id: `perk_${perk2}`, kind: 'kit', add: { perk2 } });
const arm = (weapon: WeaponKind): Mod => ({ id: `arm_${weapon}`, kind: 'kit', weapon });
const curse = (m: Mutator): Mod => ({ id: `curse_${m}`, kind: 'wild', curse: m });

export const MODS: readonly Mod[] = [
  stat('fists', { attack: 60 }),
  stat('pads', { defence: 60 }),
  stat('soda', { attack: 35, defence: 35 }),
  stat('downhill', { top: 800 }),
  stat('battery', { accel: 200 }),
  stat('wheel', { steer: 150 }),
  stat('elbows', { push: 200, attack: 20 }),
  stat('gutter', { bowl: 700, defence: 20 }),
  stat('tyres', { accel: 100, steer: 80, defence: 20 }),
  stat('lead', { top: 400, attack: 30 }),
  stat('crowd', { chain: 700, attack: 25 }),
  stat('spare', { accel: 100, defence: 40 }),
  knack('magnet'),
  knack('two'),
  knack('swivel'),
  knack('grip'),
  knack('rocket'),
  knack('heavy'),
  arm('pan'),
  arm('bat'),
  arm('noodle'),
  arm('chicken'),
  arm('cone'),
  arm('foam'),
  arm('oil'),
  { id: 'mate', kind: 'kit', mate: true },
  { id: 'minder', kind: 'kit', add: { wingAttack: 400, wingDefence: 400 } },
  {
    id: 'trick',
    kind: 'kit',
    add: { knack: { magnet: 300, two: 300, swivel: 300, grip: 300, rocket: 300, heavy: 300 } },
  },
  curse('lowgrav'),
  curse('bats'),
  curse('bigheads'),
  curse('traffic'),
  curse('police'),
  wild('tape', { deed: 'tape' }),
  wild('slip', { deed: 'slip' }),
  wild('crate', { deed: 'crate' }),
  wild('sidebet', { purse: 500 }),
  wild('glass', { add: { attack: 140, defence: -60 } }),
  wild('foamy', { add: { defence: 140, attack: -60 } }),
  wild('stripped', { add: { top: 1000, defence: -40 } }),
];

export const modAt = (i: number): Mod | undefined => MODS[i];

/** The mods of `picks`, broken numbers left out. */
export const modsOf = (picks: readonly number[]): Mod[] => picks.flatMap((i) => modAt(i) ?? []);

/** What a run's picks come to: `of` is a multiplier (permille) on attack and defence, `add` is added. */
export interface Fit {
  of: { attack: number; defence: number; wingAttack: number; wingDefence: number };
  add: Add[];
  weapon?: WeaponKind;
  mate: boolean;
  /** Permille on the stages' pay. */
  purse: number;
}

export function fitOf(picks: readonly number[]): Fit {
  const f: Fit = {
    of: { attack: 1000, defence: 1000, wingAttack: 1000, wingDefence: 1000 },
    add: [],
    mate: false,
    purse: 1000,
  };
  for (const m of modsOf(picks)) {
    const { attack = 0, defence = 0, wingAttack = 0, wingDefence = 0, ...rest } = m.add ?? {};
    f.of.attack += attack;
    f.of.defence += defence;
    f.of.wingAttack += wingAttack;
    f.of.wingDefence += wingDefence;
    if (Object.keys(rest).length) f.add.push(rest);
    if (m.weapon) f.weapon = m.weapon;
    if (m.mate) f.mate = true;
    f.purse += m.purse ?? 0;
  }
  return f;
}
