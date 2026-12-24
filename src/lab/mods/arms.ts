// G17: what a weapon's third and fifth stars add besides attack (docs/养成系统方案.md §5.3). The numbers' units are
// src/sim/arms.ts `ArmFx`'s: thousandths, ticks for stun and blind, a count for uses, damage for last.

import type { ArmFx } from '../../sim/arms';
import type { WeaponKind } from '../../sim/config';

export type Fx = Partial<Record<ArmFx, number>>;

/** [the third star's, the fifth's], by weapon: the one thing each. */
export const ARM_STARS: Record<WeaponKind, readonly [Fx, Fx]> = {
  pan: [{ stun: 15 }, { sweep: 1 }],
  bat: [{ reach: 300 }, { push: 250 }],
  oil: [{ big: 500 }, { uses: 1 }],
  noodle: [{ cd: 250 }, { sweep: 1 }],
  chicken: [{ cd: 250 }, { steal: 200 }],
  cone: [{ range: 4000 }, { uses: 1 }],
  foam: [{ uses: 2 }, { slow: 150 }],
  plunger: [{ slow: 120 }, { blind: 45 }],
  baguette: [{ uses: 2 }, { last: 2 }],
  hammer: [{ push: 250 }, { sweep: 1 }],
  mop: [{ big: 500 }, { reach: 300 }],
  sign: [{ stun: 15 }, { keep: 1 }],
};

/** All that `kind` has at `stars` stars. */
export const fxOf = (kind: WeaponKind, stars: number): Fx => ({
  ...(stars >= 3 ? ARM_STARS[kind][0] : null),
  ...(stars >= 5 ? ARM_STARS[kind][1] : null),
});
