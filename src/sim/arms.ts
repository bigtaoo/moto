// The five weapons the licence classes open (G17, docs/养成系统方案.md §5.3), and what a weapon's own stars do to
// it. In a table of their own; config.ts puts them at the end of WEAPON. They lie on the road only in a race with
// `WorldOpts.arms`, and the stars come in with the player's block (build.ts `arms`): a race with neither is the
// race it always was, bit for bit.

export type NewArm = 'plunger' | 'baguette' | 'hammer' | 'mop' | 'sign';

/** A weapon's numbers (config.ts WEAPON). `cls`: the licence class that opens it; `uses`: blows until it breaks. */
export interface Arm {
  dmg: number;
  reach: number;
  push: number;
  cd?: number;
  use?: string;
  /** Its shove goes the other way: towards the striker. */
  pull?: boolean;
  cls?: number;
  uses?: number;
}

/**
 * plunger: sticks, and hauls whoever it hits towards the striker, who takes some of their pace; baguette: hits
 * like nothing else three times, then snaps; hammer: hardly hurts, but nothing shoves as far or sends a body as
 * high; mop: the longest there is, and every hit leaves a wet patch on the road behind; sign: heavy and slow, and
 * the swing goes through a second rider beside the first.
 */
export const NEW_ARMS: Record<NewArm, Arm> = {
  plunger: { dmg: 1, reach: 0.9, push: 1.5, pull: true, cls: 1 },
  baguette: { dmg: 3, reach: 0.5, push: 1, cls: 2, uses: 3 },
  hammer: { dmg: 1, reach: 0.3, push: 7, cls: 3 },
  mop: { dmg: 1, reach: 1.7, push: 0.5, cls: 4 },
  sign: { dmg: 3, reach: 1, push: 2, cd: 1.9, cls: 5 },
};

/**
 * What a weapon's third and fifth stars can do. Whole numbers: thousandths, except where it says otherwise.
 * reach (of a metre): longer; push: shoves harder; cd: off the wait for the next blow; stun (ticks): the victim
 * reels for longer; slow: off the victim's pace; blind (ticks): the victim can't see; steal: added to the chance of
 * knocking a weapon loose; sweep (0 or 1): a second rider in reach is hit too; uses (count): more before it is
 * gone; last (damage): on the blow that breaks it; range (of a metre): thrown further; big: a wider spill;
 * keep (0 or 1): nothing knocks it out of the hand.
 */
export type ArmFx =
  | 'reach'
  | 'push'
  | 'cd'
  | 'stun'
  | 'slow'
  | 'blind'
  | 'steal'
  | 'sweep'
  | 'uses'
  | 'last'
  | 'range'
  | 'big'
  | 'keep';

/** One weapon's stars: thousandths a blow with it is multiplied by, instead of the player's `dealt`; its extras. */
export interface ArmBuild {
  dealt: number;
  fx: Partial<Record<ArmFx, number>>;
}
