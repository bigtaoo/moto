// Past a hundred hours (G22, docs/养成开发计划.md): how much stronger an hour a day still makes a player, every ten
// hours to the three hundredth, what the save weighs there, what plating takes from the stars, and the flea market's
// share of what the first hundred hours spend. No race is run.
//
//   npx tsx scripts/grow/tail.ts [seeds] [from]      32 seeds from the first, unless told

import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { saveSize } from './checks';
import { ALL } from './depts';
import { player } from './lives';
import { PER_HOUR, type State, strength } from './model';
import { Outcomes } from './outcome';
import { play } from './play';

const [FROM, TO, STEP] = [100, 300, 10];
const at = Array.from({ length: (TO - FROM) / STEP + 1 }, (_, i) => (FROM + i * STEP) * PER_HOUR);

/** What one seed has to say. */
interface Tail {
  /** Power at every one of `at`. */
  have: number[];
  /** Whether some ten hours added nothing at all. */
  flat: boolean;
  kb: number;
  /** Cards in stars at hour `FROM`, with plating and without. */
  on: number;
  off: number;
  /** The flea market's share of the cash spent by then. */
  flea: number;
}

const stars = (s: State): number => s.book.shots[0].lines.find((l) => l.name === '星级（卡）')?.done ?? 0;
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]): number => sum(xs) / xs.length;

function tail(seed: number, outcomes: Outcomes): Tail {
  const run = (hours: number, has: readonly string[], shots: number[]): State =>
    play(player(hours * PER_HOUR), new Set(has), seed, outcomes, shots);
  const long = run(TO, ALL, at);
  const short = run(FROM, ALL, [at[0]]);
  const { shots } = long.book;
  return {
    have: shots.map((x) => strength(x.power)),
    flat: shots.some((x, i, all) => i && x.power.atk + x.power.def <= all[i - 1].power.atk + all[i - 1].power.def),
    kb: saveSize(long) / 1024,
    on: stars(short),
    off: stars(
      run(
        FROM,
        ALL.filter((d) => d !== 'plating'),
        [at[0]],
      ),
    ),
    flea: sum(short.book.spent.map((by) => by.集市 ?? 0)) / sum(short.book.spent.flatMap((by) => Object.values(by))),
  };
}

/** The seeds dealt out to half the machine's cores. */
async function all(seeds: number, from: number): Promise<Tail[]> {
  const out: Tail[] = [];
  const kids = Math.min(seeds, Math.max(2, cpus().length >> 1));
  const one = (k: number): Promise<void> =>
    new Promise((resolve, reject) => {
      const kid = fork(fileURLToPath(import.meta.url), ['--kid', `${k}`, `${kids}`, `${seeds}`, `${from}`], {
        execArgv: process.execArgv,
      });
      kid.on('message', (r: Tail[]) => r.forEach((t, i) => (out[k + i * kids] = t)));
      kid.on('exit', (code) =>
        code || !out[k] ? reject(new Error(`种子 ${from + k} 起的那一份：${code}`)) : resolve(),
      );
    });
  await Promise.all(Array.from({ length: kids }, (_, k) => one(k)));
  return out;
}

const pct = (x: number): string => `${(100 * x).toFixed(1)}%`;

async function main(argv: string[]): Promise<void> {
  if (argv[0] === '--kid') {
    const [k, kids, seeds, from] = argv.slice(1).map(Number);
    const outcomes = new Outcomes();
    const mine: Tail[] = [];
    for (let i = k; i < seeds; i += kids) mine.push(tail(from + i, outcomes));
    process.send?.(mine);
    process.disconnect?.();
    return;
  }
  const seeds = Number(argv[0] ?? 32);
  const from = Number(argv[1] ?? 1);
  const lives = await all(seeds, from);
  const have = at.map((_, i) => mean(lives.map((l) => l.have[i])));
  console.log(`每天 1 小时，种子 ${from}–${from + seeds - 1} 的平均战力（1 是什么都没有）：`);
  for (let i = 0; i < at.length; i++) {
    const ten = i ? `  比十小时前 +${pct(have[i] / have[i - 1] - 1)}` : '';
    const fifty = i >= 5 ? `  比五十小时前 +${pct(have[i] / have[i - 5] - 1)}` : '';
    console.log(`  ${at[i] / PER_HOUR} 小时  ${have[i].toFixed(2)}${ten}${fifty}`);
  }
  const least = (of: number[]): number => Math.min(...of.slice(1).map((x, i) => x / of[i] - 1));
  console.log(
    `每十小时最少涨：平均 +${pct(least(have))}，最差的一个种子 +${pct(Math.min(...lives.map((l) => least(l.have))))}`,
  );
  console.log(`有哪十个小时一点没涨的：${lives.filter((l) => l.flat).length} 个种子`);
  const kb = lives.map((l) => l.kb);
  console.log(`${TO} 小时的存档：平均 ${mean(kb).toFixed(1)} kB，最大 ${Math.max(...kb).toFixed(1)} kB`);
  const [on, off] = [mean(lives.map((l) => l.on)), mean(lives.map((l) => l.off))];
  console.log(`${FROM} 小时的星级（卡）：有镀层 ${on.toFixed(0)}，没有 ${off.toFixed(0)}，差 ${pct(on / off - 1)}`);
  console.log(`前 ${FROM} 小时的花销里跳蚤市场占 ${pct(mean(lives.map((l) => l.flea)))}`);
}

await main(process.argv.slice(2));
