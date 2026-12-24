// Every department the plan has, in the order they open, and the three batches of content that change a
// department's numbers without being one (G00). grow-sim.ts holds the list to the game's own (src/lab/core/registry.ts).

import { archive } from './archive';
import { box } from './box';
import { crew } from './crew';
import { GARAGE } from './garage';
import { gearDept } from './gear';
import { hunt } from './hunt';
import { league } from './league';
import { LADDER, licence } from './licence';
import { lobby } from './lobby';
import { market } from './market';
import type { Dept } from './model';
import { modsDept } from './mods';
import { rally } from './rally';
import { researchDept } from './research';
import { sponsor } from './sponsor';
import { tower } from './tower';
import { train } from './train';
import { trophy } from './trophy';

/** What the game had before the lab. Always there. */
export const BASE: readonly Dept[] = [LADDER, GARAGE];

export const DEPTS: readonly Dept[] = [
  lobby,
  archive,
  box,
  modsDept,
  researchDept,
  sponsor,
  crew,
  trophy,
  train,
  licence,
  gearDept,
  rally,
  market,
  tower,
  league,
  hunt,
];

/** `rides`: the new rides and weapons (G17). `plating`: plating and basic research (G22). `roads`: the new roads (G18a, G18b). */
export const CONTENT = ['rides', 'plating', 'roads'] as const;

/** The first wave and the second, as they ship (§9.1). */
export const WAVE1 = ['lobby', 'archive', 'box', 'mods', 'research', 'sponsor'];
export const WAVE2 = [...WAVE1, 'licence', 'gear', 'rally', 'crew', 'trophy', 'market', 'train', 'roads'];
export const ALL = [...DEPTS.map((d) => d.dir), ...CONTENT];
