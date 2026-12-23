// The measured races of scripts/grow/probe.tsv, read back (G00). scripts/grow/measure.ts writes the file.

import { readFileSync } from 'node:fs';
import type { Result } from './probe';

export const COLUMNS: readonly (keyof Result)[] = [
  'place',
  'wins',
  'top3',
  'hits',
  'kos',
  'took',
  'downs',
  'crashes',
  'near',
  'shoves',
  'show',
  'time',
];

export interface Row extends Result {
  kind: string;
  /** `race`: the season (D1, D2, D3, `up` for every class above). `part`: the attribute moved. */
  name: string;
  /** `race`: share of the lab's top speed. `part`: how far the attribute moved. */
  step: number;
  div: number;
  skill: number;
  /** Player's attack and defence over the field's. */
  ratio: number;
  races: number;
}

export function readTable(): Row[] {
  const lines = readFileSync(new URL('./probe.tsv', import.meta.url), 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1);
  const head = lines[0].split('\t');
  return lines.slice(1).map((l) => {
    const f = l.split('\t');
    return Object.fromEntries(head.map((h, i) => [h, h === 'kind' || h === 'name' ? f[i] : Number(f[i])])) as never;
  });
}
