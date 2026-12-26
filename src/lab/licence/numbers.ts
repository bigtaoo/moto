// The licence office's numbers. Apart from its rules, because src/lab/core/build.ts reads them.

/**
 * How much stronger than the sim's table the rivals of the classes above D are, per class and season. On rides carried
 * over from the class below, the bot was on the podium 78 to 91 times in a hundred at the recommended power, and
 * 95 at the power a career reaches class C with. With 1.3, 1.2 and 1.15 it was 47 to 67 all the way up, and 55 there
 * (§3.3.191). §3.3.212 took every row down by the same part, 4 in the first season to 13 in the last: a title won
 * is to be followed by races won, not by two hours short of the next one. On the roads of today that is 46 to 70 at
 * the recommended power and 74 to 86 as a career gets there (§3.3.214, scripts/grow/podium.ts). The rows of C, B and
 * Legend are for their own roads and rules (G18a): rain makes the rivals fall more than the player, night brings
 * the batons in twos. The growth simulator reads every row (3.3.247, X05): a stiffer one makes its cups longer there too.
 * The podium at the recommended power is not among its checks: measure that with podium.ts, and keep it over 35.
 */
export const HARD: readonly (readonly [number, number, number])[] = [
  [1, 1, 1],
  [1.4, 1.25, 1.1],
  [1.1, 1.03, 0.9],
  [1.2, 1.15, 1],
  [1.2, 1.15, 1],
  [1.2, 1.15, 1],
  [1.1, 1.04, 0.92],
];

export const hard = (cls: number, tier: number): number => HARD[cls][Math.min(2, Math.max(0, tier))];

/** Past the last class's title each endless level multiplies its rivals by this. The sim knows seven classes. */
export const ENDLESS = 1.08;

/** The share of a class's rivals the player's own power must come to for a career held back to meet them. */
export const MET = 0.95;

/** How far over the recommended power a cup may be skipped. */
export const SKIP_AT = 1.3;
