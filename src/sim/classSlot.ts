// What every race carries of the rules only the licence classes from C up have (G18a, G18b): the rain's puddles, the
// cars coming the wrong way, a cup finale's second boss. Next to nothing: the rules come with the lab
// (./classParts.ts puts them here, src/lab/core/build.ts imports it), and no race has a class without the lab.

import type * as Parts from './classParts';

export const classSlot: { parts?: typeof Parts.PARTS } = {};

/** The rules, for a race that has one of them. Without them it is no race of its class, and is not run as one. */
export function classParts(): typeof Parts.PARTS {
  if (!classSlot.parts) throw new Error('no class rules');
  return classSlot.parts;
}
