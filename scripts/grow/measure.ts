// The probe table (G00, docs/养成开发计划.md §3): scripts/grow/probe.ts over every attribute and every power
// ratio, kept in scripts/grow/probe.tsv. The growth simulator draws its races from that file instead of running
// them, which is what lets `npm run check:grow` finish in seconds. Rerun it when the sim's races change
// (a new SIM_VERSION), not on every commit:
//
//   npx tsx scripts/grow/measure.ts [--jobs 10] [--all] [--out FILE]
//
// Rows the file already has for this SIM_VERSION are kept, so adding a ratio measures only that; --all does every
// one again. --out writes the table somewhere else, to compare it before it replaces this one.
//
// Two kinds of row. `race`: what a race is like at a power ratio, in three divisions, for two riders. `part`:
// one attribute moved on its own, everything else level with the field, at three power ratios.

import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SIM_VERSION } from '../../src/sim/config';
import { LEVEL, probe, type Result, type Setup } from './probe';
import { COLUMNS } from './table';

/** One line of the table to measure. */
interface Job {
  kind: 'race' | 'part';
  name: string;
  step: number;
  ratio: number;
  set: Partial<Setup>;
}

const TABLE = new URL('./probe.tsv', import.meta.url);
const DIVS = [0, 2, 4];
/** What the race is handed, so past the power ratio's own reach: src/lab/core/build.ts `steep` (G03). */
const RATIOS = [0.25, 0.45, 0.7, 0.85, 1, 1.15, 1.35, 1.6, 2.2, 3.2];
/** The rider of the probe's races: `new` is still learning, `able` is what the ladder was tuned with. */
const SKILLS = [0.4, 1];
const RACES = { race: 80, part: 160 };

/** Attribute, the step's size, and what it changes. Power is attack and defence; the rest is measured beside it. */
const PARTS: [string, number, (ratio: number) => Partial<Setup>][] = [
  ['level', 0, () => ({})],
  ...[-0.1, 0.1, 0.25].flatMap((d): [string, number, (r: number) => Partial<Setup>][] => [
    ['attack', d, (r) => ({ attack: r * (1 + d) })],
    ['defence', d, (r) => ({ defence: r * (1 + d) })],
  ]),
  ...[-2, -1, 1, 2].map((d): [string, number, () => Partial<Setup>] => ['top', d, () => ({ lab: 0.5 + d / 4 })]),
  ...[0.15, 0.3].map((d): [string, number, () => Partial<Setup>] => ['accel', d, () => ({ accel: 1 + d })]),
  ...[0.1, 0.2].map((d): [string, number, () => Partial<Setup>] => ['steer', d, () => ({ steer: 1 + d })]),
  ...[0.15, 0.3].map((d): [string, number, () => Partial<Setup>] => ['push', d, () => ({ push: 1 + d })]),
  ...[0.5, 1].map((d): [string, number, () => Partial<Setup>] => ['chain', d, () => ({ chain: 1 + d })]),
  ...[0.5, 1].map((d): [string, number, () => Partial<Setup>] => ['bowl', d, () => ({ bowl: 1 + d })]),
  ...[0.5].map((d): [string, number, () => Partial<Setup>] => ['knack', d, () => ({ knack: 1 + d })]),
  ...[0, 1, 2, 3, 4, 5].map((k): [string, number, () => Partial<Setup>] => ['perk2', k, () => ({ perk2: k })]),
  ...[0, 4].map((n): [string, number, () => Partial<Setup>] => ['upTop', n, () => ({ upTop: n })]),
  ...[0, 4].map((n): [string, number, () => Partial<Setup>] => ['upSteer', n, () => ({ upSteer: n })]),
  ...[0, 1, 2].map((n): [string, number, () => Partial<Setup>] => ['upHp', n, () => ({ upHp: n })]),
];

function jobs(): Job[] {
  const out: Job[] = [];
  for (const [name, at] of [
    ['D1', { cls: 0, tier: 0 }],
    ['D2', { cls: 0, tier: 1 }],
    ['D3', { cls: 0, tier: 2 }],
    ['up', { cls: 3, tier: 1 }],
  ] as [string, Partial<Setup>][])
    for (const lab of name === 'up' ? [0, 0.5, 1] : [0.5])
      for (const div of DIVS)
        for (const skill of SKILLS)
          for (const ratio of RATIOS)
            out.push({ kind: 'race', name, step: lab, ratio, set: { ...at, lab, div, skill } });
  for (const [name, step, change] of PARTS)
    for (const div of DIVS)
      for (const ratio of [0.8, 1, 1.25])
        out.push({
          kind: 'part',
          name,
          step,
          ratio,
          set: { cls: 3, tier: 1, lab: 0.5, skill: 0.7, div, attack: ratio, defence: ratio, ...change(ratio) },
        });
  return out;
}

const full = (j: Job): Setup => ({ ...LEVEL, attack: j.ratio, defence: j.ratio, races: RACES[j.kind], ...j.set });

/** What a line is a measurement of: its columns up to `races`. */
const KEY = 7;

/** The file's lines by what they measure, if they are this sim's. */
function kept(): Map<string, string> {
  const [note, , ...lines] = readFileSync(TABLE, 'utf8').trim().split(/\r?\n/);
  if (!note.endsWith(`SIM_VERSION ${SIM_VERSION}`)) return new Map();
  return new Map(lines.map((l) => [l.split('\t').slice(0, KEY).join('\t'), l]));
}

const key = (j: Job, s: Setup): string => [j.kind, j.name, j.step, s.div, s.skill, j.ratio, s.races].join('\t');

const row = (j: Job, s: Setup, r: Result): string =>
  [key(j, s), ...COLUMNS.map((c) => Number(r[c].toFixed(c === 'time' || c === 'show' ? 0 : 3)))].join('\t');

async function main(argv: string[]): Promise<void> {
  const at = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : '');
  const all = jobs();
  const old = argv.includes('--all') ? new Map<string, string>() : kept();
  const rows = all.map((j) => old.get(key(j, full(j))) ?? '');
  const todo = all.flatMap((_, i) => (rows[i] ? [] : [i]));
  const width = Math.min(Number(at('--jobs')) || Math.max(1, cpus().length >> 1), todo.length);
  let next = 0;
  let done = 0;
  const began = Date.now();
  await Promise.all(
    Array.from(
      { length: width },
      () =>
        new Promise<void>((resolve, reject) => {
          const kid = fork(fileURLToPath(import.meta.url), ['--kid'], { execArgv: process.execArgv });
          const give = () => {
            if (next >= todo.length) return kid.disconnect();
            const i = todo[next++];
            kid.send({ i, s: full(all[i]) });
          };
          kid.on('message', ({ i, r }: { i: number; r: Result }) => {
            rows[i] = row(all[i], full(all[i]), r);
            if (++done % 50 === 0) console.log(`${done}/${todo.length}  ${Math.round((Date.now() - began) / 1000)} s`);
            give();
          });
          kid.on('exit', (code) => (code ? reject(new Error(`probe worker: ${code}`)) : resolve()));
          give();
        }),
    ),
  );
  const head = ['kind', 'name', 'step', 'div', 'skill', 'ratio', 'races', ...COLUMNS].join('\t');
  writeFileSync(
    at('--out') || TABLE,
    `# npx tsx scripts/grow/measure.ts, SIM_VERSION ${SIM_VERSION}\n${head}\n${rows.join('\n')}\n`,
  );
  console.log(`${todo.length} of ${all.length} rows in ${Math.round((Date.now() - began) / 1000)} s`);
}

if (process.argv.includes('--kid')) {
  process.on('message', ({ i, s }: { i: number; s: Setup }) => process.send?.({ i, r: probe(s) }));
} else if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main(process.argv.slice(2));
}
