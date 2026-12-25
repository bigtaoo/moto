// The growth simulator (G00, docs/养成系统方案.md §3.4): three players, 1,800 races each, one of them on to 300
// hours, without a picture and without a race. Reads scripts/grow/probe.tsv; no race is run here.
//
//   npx tsx scripts/grow-sim.ts            the nine checks, 8 seeds (npm run check:grow)
//   npx tsx scripts/grow-sim.ts --full     the same with 32 seeds, the timetable and the money; red is allowed
//   npx tsx scripts/grow-sim.ts --wave 1   the first wave as it ships, or the second (2); red is allowed

import { SHELLS } from '../src/lab/core/registry';
import { judge } from './grow/checks';
import { ALL, DEPTS, WAVE1, WAVE2 } from './grow/depts';
import { lives, player, SEEDS_FULL } from './grow/lives';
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

const print = (s: State): string => JSON.stringify([s.cash, s.data, s.cls, s.tier, s.div, s.plus, s.at, s.book.news]);
const pct = (x: number): string => `${Math.round(100 * x)}%`;
const money = (x: number): string => (x >= 1e6 ? `${(x / 1e6).toFixed(2)}M` : `${Math.round(x / 1000)}k`);

function timetable(s: State): void {
  console.log(`\n${s.who.name}，${s.who.races} 场：`);
  const at = s.book.reached.map((r, i) => `${CLASS_NAMES[i]} ${(r / PER_HOUR).toFixed(1)}`).join('  ');
  console.log(`  到达各档（小时）：${at}${s.plus ? `  无尽 +${s.plus}` : ''}`);
  for (const x of s.book.shots) {
    const p = x.power;
    const where = `${CLASS_NAMES[x.cls]}${x.tier + 1}${x.plus ? `+${x.plus}` : ''}`;
    console.log(
      `  第 ${Math.round(x.at)} 场  ${where}  比 ${x.ratio.toFixed(2)}  拍 +${pct(p.atk)} 耐 +${pct(p.def)} 速 +${p.top.toFixed(1)}  ` +
        x.lines.map((l) => `${l.name.replace(/（.*/, '')} ${Math.round(l.done)}`).join(' '),
    );
  }
  const hours = s.races / PER_HOUR;
  const { cards = 0, gear = 0, data = 0 } = s.book.got;
  console.log(
    `  每小时：卡 ${(cards / hours).toFixed(0)}，装备 ${(gear / hours).toFixed(1)}，数据 ${(data / hours).toFixed(0)}`,
  );
}

/** §3.2, §3.5 and §3.6, each an average over the one-hour lives. */
function classTables(many: State[]): void {
  const rows = classRows(many);
  const line = (by: Record<string, number>) =>
    Object.entries(by)
      .map(([k, v]) => `${k} ${pct(v)}`)
      .join('  ');
  console.log(`\n每天 1 小时，${many.length} 个种子的平均：`);
  console.log(`  到达各档（小时）：${rows.map((r) => `${CLASS_NAMES[r.cls]} ${r.at.toFixed(1)}`).join('  ')}`);
  const top = rows[rows.length - 1];
  console.log(
    `  ${CLASS_NAMES[top.cls]}档打完：${top.done.toFixed(1)} 小时（${many.length} 个里 ${top.lives} 个打完）`,
  );
  console.log(
    `  每小时：卡 ${perHour(many, 'cards').toFixed(0)}，装备 ${perHour(many, 'gear').toFixed(1)}，数据 ${perHour(many, 'data').toFixed(0)}`,
  );
  console.log(
    `  100 小时：${lineRows(many)
      .map((l) => `${l.name} ${Math.round(l.done)}/${l.of}（${pct(l.done / l.of)}）`)
      .join('  ')}`,
  );
  console.log('\n每档末的战力（攻防平均，对手取该档第 3 赛季）：');
  for (const r of rows)
    if (r.lives)
      console.log(
        `  ${CLASS_NAMES[r.cls]}  对手 ${r.foe.toFixed(2)}  比 ${r.ratio.toFixed(2)}  速 +${r.top.toFixed(1)}  ${line(r.parts)}`,
      );
  console.log('\n每档的钱：');
  for (const r of rows)
    if (r.lives) console.log(`  ${CLASS_NAMES[r.cls]}  收入 ${money(r.earned)}  花钱口 ${pct(r.share)}  ${line(r.by)}`);
}

function main(argv: string[]): void {
  const wave = argv.includes('--wave') ? argv[argv.indexOf('--wave') + 1] : '';
  const full = argv.includes('--full') || wave !== '';
  const has = new Set(wave === '1' ? WAVE1 : wave === '2' ? WAVE2 : ALL);
  const mine = DEPTS.map((d) => d.dir).sort();
  const game = SHELLS.flatMap((s) => (s.id === 'core' ? [] : [s.id])).sort();
  if (`${mine}` !== `${game}`) throw new Error(`模拟器的部门和游戏的对不上：${mine} / ${game}`);

  const l = lives(has, 1, full ? SEEDS_FULL : undefined);
  const wrong = [l.short, l.long, l.endless, ...l.many].flatMap((s) =>
    sane(s).map((w) => `${s.who.name}（${s.who.races} 场）：${w}`),
  );
  if (print(play(player(1, 1800), has)) !== print(l.hour)) wrong.push('同一个种子跑两遍，结果不一样');

  if (tableVersion() !== SIM_VERSION)
    wrong.push(
      `探针表是 SIM_VERSION ${tableVersion()} 量的，游戏现在是 ${SIM_VERSION}：重跑 npx tsx scripts/grow/measure.ts --all`,
    );

  wrong.push(...stale());

  if (full) {
    for (const s of [l.short, l.hour, l.long, l.endless]) timetable(s);
    classTables(l.many);
    console.log('');
  }
  const { asked, skipped } = judge(l, has);
  for (const v of asked) {
    console.log(`${v.ok ? '绿' : '红'}  ${v.id}. ${v.name}`);
    for (const f of v.found) console.log(`      ${f}`);
  }
  for (const v of skipped) {
    console.log(`先不算  ${v.id}. ${v.name}（部门没到齐；按现在开着的，${v.ok ? '绿' : '红'}）`);
    if (!v.ok) for (const f of v.found) console.log(`      ${f}`);
  }
  for (const w of wrong) console.log(`红  ${w}`);
  const red = asked.filter((v) => !v.ok).length;
  const later = skipped.length
    ? `，${skipped.length} 条等部门做出来再查（${skipped.map((v) => v.id).join('、')}）`
    : '';
  console.log(`check:grow：${has.size} 个部门，${asked.length} 条查了，${red} 条红${later}；三种玩家都跑完，两遍一样`);
  if (wrong.length || (red && !full)) process.exit(1);
}

main(process.argv.slice(2));
