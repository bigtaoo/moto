// Past a hundred hours (G22, docs/养成开发计划.md): how much stronger an hour a day still makes a player, every ten
// hours to the three hundredth, what the save weighs there, and what plating takes from the stars. No race is run.
//
//   npx tsx scripts/grow/tail.ts [seeds]

import { saveSize } from './checks';
import { ALL } from './depts';
import { player } from './lives';
import { PER_HOUR, type Shot, type State, strength } from './model';
import { Outcomes } from './outcome';
import { play } from './play';

const [FROM, TO, STEP] = [100, 300, 10];
const at = Array.from({ length: (TO - FROM) / STEP + 1 }, (_, i) => (FROM + i * STEP) * PER_HOUR);
const seeds = Number(process.argv[2] ?? 32);
const outcomes = new Outcomes();

const run = (hours: number, has: readonly string[], shots: number[]): State[] =>
  Array.from({ length: seeds }, (_, i) => play(player(1, hours * PER_HOUR), new Set(has), 1 + i, outcomes, shots));
const mean = (of: State[], what: (x: Shot) => number, i: number): number =>
  of.reduce((n, s) => n + what(s.book.shots[i]), 0) / of.length;
const pct = (x: number): string => `${(100 * x).toFixed(1)}%`;

const lives = run(TO, ALL, at);
const have = at.map((_, i) => mean(lives, (x) => strength(x.power), i));
console.log(`每天 1 小时，${seeds} 个种子的平均战力（1 是什么都没有）：`);
for (let i = 0; i < at.length; i++) {
  const ten = i ? `  比十小时前 +${pct(have[i] / have[i - 1] - 1)}` : '';
  const fifty = i >= 5 ? `  比五十小时前 +${pct(have[i] / have[i - 5] - 1)}` : '';
  console.log(`  ${at[i] / PER_HOUR} 小时  ${have[i].toFixed(2)}${ten}${fifty}`);
}
const flat = lives.filter((s) =>
  s.book.shots.some((x, i, all) => i && x.power.atk + x.power.def <= all[i - 1].power.atk + all[i - 1].power.def),
);
console.log(`有哪十个小时一点没涨的：${flat.length} 个种子`);

const kb = lives.map((s) => saveSize(s) / 1024);
console.log(
  `${TO} 小时的存档：平均 ${(kb.reduce((a, b) => a + b) / kb.length).toFixed(1)} kB，最大 ${Math.max(...kb).toFixed(1)} kB`,
);

const stars = (of: State[]): number => mean(of, (x) => x.lines.find((l) => l.name === '星级（卡）')?.done ?? 0, 0);
const [on, off] = [ALL, ALL.filter((d) => d !== 'plating')].map((has) => stars(run(FROM, has, [at[0]])));
console.log(`100 小时的星级（卡）：有镀层 ${on.toFixed(0)}，没有 ${off.toFixed(0)}，差 ${pct(on / off - 1)}`);
