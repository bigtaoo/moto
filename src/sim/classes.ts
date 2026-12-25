// The licence classes (G02, docs/养成系统方案.md §6.1): how much harder the rivals hit and are to hit in each,
// and how fast they ride. Plain numbers, tuned by G00. Imports nothing, so the ladder can read it.

export interface LicenceClass {
  /** The rivals' attack and defence alike, thousandths, per season (Amateur, Pro, Legend). */
  foe: readonly [number, number, number];
  /** Rivals' top speed on top of the table for the class, m/s. */
  top: number;
}

/** D, C, B, A, S, SS, Legend: WorldOpts.cls indexes this. */
export const CLASSES: readonly LicenceClass[] = [
  { foe: [1000, 1130, 1270], top: 0 },
  { foe: [1430, 1620, 1820], top: 1 },
  { foe: [2050, 2250, 2550], top: 2 },
  { foe: [2900, 3250, 3750], top: 3 },
  { foe: [4250, 4750, 5500], top: 4 },
  { foe: [6050, 6800, 7700], top: 5 },
  { foe: [8450, 9600, 11000], top: 6 },
];

/** What a thing costs in each class, class D 1 (docs/养成系统方案.md §4.3): the lab's prices (src/lab/core/price.ts)
 *  and the classes' own rides (rides.ts). */
export const CLASS_PRICE: readonly number[] = [1, 1.8, 3.25, 5.7, 9.4, 14.8, 25];

/** The most top speed the lab may give the player in each class, thousandths of a m/s. */
export const LAB_TOP: readonly number[] = [1000, 2000, 3000, 4000, 5000, 6000, 7000];

/**
 * Rivals' extra top speed past the D class, per season and division: what TIERS[].top is for D. The rides
 * carry over and the upgrades start again from nothing, so every class rides the fastest one from its first
 * race; the lead left to the player is the ladder's own (LEAD). Each class adds its `top`.
 */
export const CLASS_TOP: readonly (readonly number[])[] = [
  [4.2, 11.3, 12.8, 12.9, 13],
  [15.9, 16, 16.1, 16.2, 16.3],
  [19.2, 19.3, 19.4, 19.5, 19.6],
];
