// Seeded numbers outside the sim (§3.3.213): the one copy of the generator that the crates, the market, the week's
// roads, the made music and the growth simulator each used to have. The sim has its own (src/sim/rng.ts). What comes
// out of here is in people's saves and weeks: src/lab/core/pins.test.ts holds it to what it was.

/** Numbers in [0, 1), the same row for the same seed (mulberry32). */
export function stream(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The row for draw `no` of a save's own seed: a crate, a stall of the market. */
export const rolls = (seed: number, no: number): (() => number) => stream(seed ^ Math.imul(no + 1, 0x9e3779b1));

/** The row for a week's number and a salt, which are both small and close together. */
export const dice = (seed: number, salt: number): (() => number) =>
  stream(Math.imul(seed, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b));

/** One whole number out of a day's or a week's, stirred, so that two running are not neighbours. */
export function spin(day: number, salt: number): number {
  let h = (Math.imul(day, 2654435761) + Math.imul(salt, 40503)) >>> 0;
  h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}
