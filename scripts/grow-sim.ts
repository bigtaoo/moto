// The growth simulator (G00, docs/养成系统方案.md §3.4): six players, 150 hours each and many times over, one life of
// each on to 300 hours, without a picture and without a race. Reads scripts/grow/probe.tsv; no race is run here.
//
// A check goes red over the players it is about: the hour-a-day one for all but check 5, and for 3 and 8 the one who
// races the career and nothing else as well. What the others go over is printed as 只看 and stops nothing (§3.3.222).
//
//   npx tsx scripts/grow-sim.ts            the nine checks, 16 seeds (npm run check:grow)
//   npx tsx scripts/grow-sim.ts --full     the same with 32 seeds, the timetable and the money; red is allowed
//   npx tsx scripts/grow-sim.ts --full --from 33   other lives than those the prices were tuned on (seeds 33-64)
//   npx tsx scripts/grow-sim.ts --wave 1   the first wave as it ships, or the second (2); red is allowed

import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { SHELLS } from '../src/lab/core/registry';
import { ALL, DEPTS, WAVE1, WAVE2 } from './grow/depts';
import { judge, type Verdict } from './grow/judge';
import { type Cast, CAST, live, SEEDS_FULL } from './grow/lives';
import { CLASS_NAMES, PER_HOUR, type State } from './grow/model';
import { play } from './grow/play';
import { classRows, lineRows, perHour } from './grow/rows';
import { stale } from './grow/stamp';
import { tableVersion } from './grow/table';
import { SIM_VERSION } from '../src/sim/config';

/** What must hold whatever is built: everyone gets to the end, no wallet goes below zero, no number is lost. */
function sane(s: State): string[] {
  const bad: string[] = [];
  if (s.races < s.who.races) bad.push(`只跑到第 ${s.races} 场`);
  for (const [k, v] of Object.entries({ cash: s.cash, data: s.data, races: s.races }))
    if (!Number.isFinite(v) || v < 0) bad.push(`${k} = ${v}`);
  if (JSON.stringify(s.at).includes('null')) bad.push('部门的账里有算不出来的数');
  return bad;
}

/** What a player's process has to print, in order. */
const said: string[] = [];
const say = (line: string): void => void said.push(line);

const print = (s: State): string => JSON.stringify([s.cash, s.data, s.cls, s.tier, s.div, s.plus, s.at, s.book.news]);
const pct = (x: number): string => `${Math.round(100 * x)}%`;
const money = (x: number): string => (x >= 1e6 ? `${(x / 1e6).toFixed(2)}M` : `${Math.round(x / 1000)}k`);

function timetable(s: State): void {
  say(`\n${s.who.name}，${s.who.races} 场：`);
  const at = s.book.reached.map((r, i) => `${CLASS_NAMES[i]} ${(r / PER_HOUR).toFixed(1)}`).join('  ');
  say(`  到达各档（小时）：${at}${s.plus ? `  无尽 +${s.plus}` : ''}`);
  for (const x of s.book.shots) {
    const p = x.power;
    const where = `${CLASS_NAMES[x.cls]}${x.tier + 1}${x.plus ? `+${x.plus}` : ''}`;
    say(
      `  第 ${Math.round(x.at)} 场  ${where}  比 ${x.ratio.toFixed(2)}  拍 +${pct(p.atk)} 耐 +${pct(p.def)} 速 +${p.top.toFixed(1)}  ` +
        x.lines.map((l) => `${l.name.replace(/（.*/, '')} ${Math.round(l.done)}`).join(' '),
    );
  }
  const hours = s.races / PER_HOUR;
  const { cards = 0, gear = 0, data = 0 } = s.book.got;
  say(
    `  每小时：卡 ${(cards / hours).toFixed(0)}，装备 ${(gear / hours).toFixed(1)}，数据 ${(data / hours).toFixed(0)}`,
  );
}

/** §3.2, §3.5 and §3.6, each an average over a player's lives. */
function classTables({ who, many }: Cast): void {
  const rows = classRows(many);
  const line = (by: Record<string, number>) =>
    Object.entries(by)
      .map(([k, v]) => `${k} ${pct(v)}`)
      .join('  ');
  say(`\n${who}，${many.length} 个种子的平均：`);
  say(`  到达各档（小时）：${rows.map((r) => `${CLASS_NAMES[r.cls]} ${r.at.toFixed(1)}`).join('  ')}`);
  const top = rows[rows.length - 1];
  say(
    `  ${CLASS_NAMES[top.cls]}档打完：${top.lives ? top.done.toFixed(1) : '—'} 小时（${many.length} 个里 ${top.lives} 个打完）`,
  );
  say(
    `  每小时：卡 ${perHour(many, 'cards').toFixed(0)}，装备 ${perHour(many, 'gear').toFixed(1)}，数据 ${perHour(many, 'data').toFixed(0)}`,
  );
  say(
    `  100 小时：${lineRows(many)
      .map((l) => `${l.name} ${Math.round(l.done)}/${l.of}（${pct(l.done / l.of)}）`)
      .join('  ')}`,
  );
  say('\n每档末的战力（攻防平均，对手取该档第 3 赛季）：');
  for (const r of rows)
    if (r.lives)
      say(
        `  ${CLASS_NAMES[r.cls]}  对手 ${r.foe.toFixed(2)}  比 ${r.ratio.toFixed(2)}  速 +${r.top.toFixed(1)}  ${line(r.parts)}`,
      );
  say('\n每档的钱：');
  for (const r of rows)
    if (r.lives) say(`  ${CLASS_NAMES[r.cls]}  收入 ${money(r.earned)}  花钱口 ${pct(r.share)}  ${line(r.by)}`);
}

/** Everything one player of the cast has to answer. */
interface Report {
  said: string[];
  found: Verdict[];
  wrong: string[];
}

function report(i: number, has: ReadonlySet<string>, full: boolean, from: number): Report {
  const c = live(i, has, full ? SEEDS_FULL : undefined, from);
  const wrong = [c.endless, ...c.many].flatMap((s) => sane(s).map((w) => `${c.who}（${s.who.races} 场）：${w}`));
  const [first] = c.many;
  if (!i && print(play(first.who, has, from)) !== print(first)) wrong.push('同一个种子跑两遍，结果不一样');
  if (full) {
    timetable(c.endless);
    classTables(c);
  }
  return { said, found: judge(c, has), wrong };
}

/** A process a player, as many at once as half the machine's cores, or two. */
async function all(argv: string[]): Promise<Report[]> {
  const out: Report[] = [];
  let next = 0;
  const one = (i: number): Promise<void> =>
    new Promise((resolve, reject) => {
      const kid = fork(fileURLToPath(import.meta.url), ['--kid', `${i}`, ...argv], { execArgv: process.execArgv });
      kid.on('message', (r: Report) => {
        out[i] = r;
      });
      kid.on('exit', (code) => (code || !out[i] ? reject(new Error(`${CAST[i].name}: ${code}`)) : resolve()));
    });
  const lane = async (): Promise<void> => {
    while (next < CAST.length) await one(next++);
  };
  await Promise.all(Array.from({ length: Math.max(2, cpus().length >> 1) }, lane));
  return out;
}

async function main(argv: string[]): Promise<void> {
  const wave = argv.includes('--wave') ? argv[argv.indexOf('--wave') + 1] : '';
  const full = argv.includes('--full') || wave !== '';
  const from = argv.includes('--from') ? Number(argv[argv.indexOf('--from') + 1]) : 1;
  const has = new Set(wave === '1' ? WAVE1 : wave === '2' ? WAVE2 : ALL);
  if (argv[0] === '--kid') {
    process.send?.(report(Number(argv[1]), has, full, from));
    process.disconnect?.();
    return;
  }
  const mine = DEPTS.map((d) => d.dir).sort();
  const game = SHELLS.flatMap((s) => (s.id === 'core' ? [] : [s.id])).sort();
  if (`${mine}` !== `${game}`) throw new Error(`模拟器的部门和游戏的对不上：${mine} / ${game}`);

  const wrong = stale();
  if (tableVersion() !== SIM_VERSION)
    wrong.push(
      `探针表是 SIM_VERSION ${tableVersion()} 量的，游戏现在是 ${SIM_VERSION}：重跑 npx tsx scripts/grow/measure.ts --all`,
    );
  const reports = await all(argv);
  const found = reports.flatMap((r) => r.found);
  wrong.push(...reports.flatMap((r) => r.wrong));
  for (const r of reports) for (const line of r.said) console.log(line);
  if (full) console.log('');

  for (const { id, name, asked } of found.filter((v, i) => found.findIndex((x) => x.id === v.id) === i)) {
    const mine = found.filter((v) => v.id === id);
    const ok = mine.every((v) => v.ok || !v.binds);
    console.log(asked ? `${ok ? '绿' : '红'}  ${id}. ${name}` : `先不算  ${id}. ${name}（部门没到齐）`);
    for (const v of mine) {
      const how = v.binds ? (v.ok ? '绿' : '红') : `只看，${v.ok ? '没过线' : '过线'}`;
      console.log(`      ${how}  ${v.who}：${v.found.join('；')}`);
    }
  }
  for (const w of wrong) console.log(`红  ${w}`);
  const ids = (of: Verdict[]): number[] => [...new Set(of.map((v) => v.id))].sort();
  const red = ids(found.filter((v) => v.asked && v.binds && !v.ok));
  const seen = ids(found.filter((v) => v.asked && !v.binds && !v.ok));
  const only = seen.length ? `；只看的玩家在第 ${seen.join('、')} 条过线，不拦` : '';
  const later = ids(found.filter((v) => !v.asked));
  const rest = later.length ? `，${later.length} 条等部门做出来再查（${later.join('、')}）` : '';
  console.log(
    `check:grow：${has.size} 个部门，${CAST.length} 种玩家，${ids(found).length - later.length} 条查了，${red.length} 条红${rest}${only}`,
  );
  if (wrong.length || (red.length && !full)) process.exit(1);
}

await main(process.argv.slice(2));
