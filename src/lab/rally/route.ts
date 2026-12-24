// G12: where a rally goes. The week and the level decide it and nothing else, so everybody rides the same eight
// stages; what a run is offered on the way is its own (./mods.ts).

import { DIVISIONS } from '../../sim/ladder';
import { STAGES } from './table';

export interface Stage {
  div: number;
  seed: number;
}

/** Numbers in [0, 1) out of `seed` and `salt` (mulberry32). */
export function dice(seed: number, salt: number): () => number {
  let a = (Math.imul(seed, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The eight stages of week `w` (src/weekly.ts `weekOf`) at level `lv`: never the same place twice running. */
export function routeOf(w: number, lv: number): Stage[] {
  const roll = dice(w, lv);
  const out: Stage[] = [];
  for (let i = 0; i < STAGES; i++) {
    const last = out[i - 1]?.div;
    const open = DIVISIONS.map((_, d) => d).filter((d) => d !== last);
    out.push({ div: open[Math.floor(roll() * open.length)], seed: 1 + Math.floor(roll() * 99991) });
  }
  return out;
}
