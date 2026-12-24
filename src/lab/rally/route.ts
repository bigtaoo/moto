// G12: where a rally goes. The week and the level decide it and nothing else, so everybody rides the same eight
// stages; what a run is offered on the way is its own (./mods.ts).

import { dice } from '../../dice';
import { DIVISIONS } from '../../sim/ladder';
import { STAGES } from './table';

export interface Stage {
  div: number;
  seed: number;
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
