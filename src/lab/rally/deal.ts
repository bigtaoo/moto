// G12: the three mods on offer after a stage, one of each kind. The run's own seed and the stage decide them, and the
// save keeps them, so a page closed and opened again shows the same three.

import type { Save } from '../../meta';
import type { Add } from '../core/dept';
import { type Kind, MODS } from './mods';
import { dice } from '../../dice';
import type { Run } from './run';
import { useful } from './ride';

const KINDS: readonly Kind[] = ['stat', 'kit', 'wild'];

export function deal(save: Pick<Save, 'garage'>, r: Run, adds: readonly Add[]): number[] {
  const roll = dice(r.seed, r.at);
  const last = r.picks[r.picks.length - 1];
  const all = MODS.map((_, i) => i);
  const fine = all.filter((i) => i !== last && useful(save, r, adds, i));
  const out: number[] = [];
  for (const kind of KINDS) {
    const left = fine.filter((i) => !out.includes(i));
    const of = left.filter((i) => MODS[i].kind === kind);
    // a run with its hands full has nothing more of a kind to want: another number instead
    const from = of.length ? of : left.filter((i) => MODS[i].kind !== 'kit');
    const at = roll();
    out.push(from.length ? from[Math.floor(at * from.length)] : all.filter((i) => !out.includes(i))[0]);
  }
  return out;
}
