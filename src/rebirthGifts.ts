// The metal of the licence badge in the garage and of the frame round the player's row in the standings (T07,
// §3.3.127; by class since G10): the classes up to B come with a paint each (src/shop.ts' `reborn` paints), and
// from A up the frame goes on and changes metal with every class. No i18n here: the views look up its name.
// On the first screen: the standings read `frameOf`.

export type Metal = 'plain' | 'bronze' | 'silver' | 'gold' | 'diamond';

const METALS: readonly Metal[] = ['bronze', 'silver', 'gold', 'diamond'];

/** The class the first metal comes with: A. Before G10 it took five rebuilds, so nobody's went down. */
const FIRST = 3;

/** The badge's metal in class `n`. */
export const metalOf = (n: number): Metal =>
  n < FIRST ? 'plain' : METALS[Math.min(METALS.length - 1, Math.floor(n) - FIRST)];

/** The nameplate frame the player's row wears in the standings, or null below class A. */
export const frameOf = (n: number): Metal | null => (n < FIRST ? null : metalOf(n));
