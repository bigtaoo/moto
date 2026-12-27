// The progression tables of docs/平衡表.md, (G00). The classes come from src/sim/classes.ts, the rest from
// the growth simulator (scripts/grow/), which takes the game's own tables wherever a department has one.

import { CAP, DROPS, levelPrice, MAIN, MOTOR, PER_LEVEL, QUALITY, REROLL, USEFUL } from '../../scripts/grow/gear';
import { FAIR, SKIP } from '../../scripts/grow/licence';
import { CLASS_NAMES, PRICE, PRIZE } from '../../scripts/grow/model';
import { FOR_CURRENT, PER_STAR, PLATE, STAR_CARDS, STAR_CASH, TOP_PER_STAR } from '../../scripts/grow/mods';
import { BASIC, CASH, DATA, GAIN, LAYER_CLASS, PURSE, TOP_PER_LAYER } from '../../scripts/grow/research';
import { BASIC_AT } from '../../src/lab/research/tree';
import { CLASSES, LAB_TOP } from '../../src/sim/classes';

const row = (...c: (string | number)[]): string => `| ${c.join(' | ')} |`;
const table = (head: string[], rows: (string | number)[][]): string[] => [
  row(...head),
  row(...head.map(() => '---')),
  ...rows.map((r) => row(...r)),
  '',
];
/** At most `d` decimals, without the noise of adding tenths. */
const x = (v: number, d = 2): string => String(Number(v.toFixed(d)));
const pct = (v: number): string => `${x(v * 100, 1)}%`;
const money = (v: number): string => `$${Math.round(v).toLocaleString('en-US')}`;
const sum = (a: readonly number[]): number => a.reduce((p, q) => p + q, 0);

/** What falls in a class: 1.4 is six fine ones to four rare ones. */
const drop = (q: number): string => {
  const low = Math.floor(q);
  const up = q - low;
  return up < 1e-9 ? QUALITY[low] : `${QUALITY[low]} ${pct(1 - up)}，${QUALITY[low + 1]} ${pct(up)}`;
};
/** Prices of the levels a class opens, in one slot. */
const levels = (c: number): number => {
  let all = 0;
  for (let n = (CAP[c - 1] ?? 0) + 1; n <= CAP[c]; n++) all += levelPrice(n);
  return all;
};

export const growTables = (): string[] => [
  '## 养成（G00）',
  '',
  '方案见 [养成系统方案.md](养成系统方案.md)。执照的对手倍率和极速是游戏里的数（`src/sim/classes.ts`）；其余是成长模拟器用的数（`scripts/grow/`），奖金、档位价和升级线直接用游戏里的（§3.3.208）。跑出来的结果（到达时间、每档末的战力、钱的账）在方案 §3.2、§3.5、§3.6，用 `npx tsx scripts/grow-sim.ts --full` 重算。',
  '',
  '### 执照档位',
  '',
  ...table(
    ['档', '对手攻防（业余 / 职业 / 大师）', '对手极速', '试验所极速上限', '奖金', '档位价'],
    CLASSES.map((c, i) => [
      CLASS_NAMES[i],
      c.foe.map((f) => `×${x(f / 1000)}`).join(' / '),
      `+${c.top} m/s`,
      `+${x(LAB_TOP[i] / 1000)} m/s`,
      `×${PRIZE[i]}`,
      `×${PRICE[i]}`,
    ]),
  ),
  `推荐战力是对手的 ${x(FAIR)} 倍。跳级考要 ${x(SKIP.at)} 倍，跳过的奖金付 ${pct(SKIP.pay)}。`,
  '',
  '### 星级和镀层',
  '',
  ...table(
    ['升到', '卡', '现金（× 档位价）', '累计卡', '武器的攻、车的防', '车的极速'],
    STAR_CARDS.map((c, i) => [
      `${i + 2} 星`,
      c,
      money(STAR_CASH[i]),
      sum(STAR_CARDS.slice(0, i + 1)),
      `+${pct(PER_STAR * (i + 1))}`,
      `+${x(TOP_PER_STAR * (i + 1))} m/s`,
    ]),
  ),
  `满星以后镀层：每层 ${PLATE.cards} 张卡加 ${money(PLATE.cash)} × 档位价，一层比一层贵 ${pct(PLATE.grow - 1)}，每层 +${pct(PLATE.gain)}。有镀层以后满星的东西照样出卡，没满星的先出。箱子有 ${pct(FOR_CURRENT)} 的概率出当前用的车或武器的卡。`,
  '',
  '### 研究',
  '',
  ...table(
    ['层', '开放的档', '五级共要数据', '五级共要现金', '结构线、拍击线点满这一层', '动力线点满这一层'],
    LAYER_CLASS.map((c, i) => [
      i + 1,
      CLASS_NAMES[c],
      (DATA * (i + 1) * 15).toLocaleString('en-US'),
      money(CASH * (i + 1) * 15 * PRICE[c]),
      `+${pct(GAIN * (i + 1) * 5)}`,
      `+${x(TOP_PER_LAYER)} m/s`,
    ]),
  ),
  `四条线都是这个价。第 ${BASIC_AT} 层点满以后就开基础研究（§3.3.259 以前要 15 层全满），接着第 ${LAYER_CLASS.length} 层往下算：第一级 +${pct(BASIC.gain)}（动力线攻、防各一半，经营线是现金和数据各 +${pct(PURSE)}），每五级多 0.5 个百分点，${BASIC.data.toLocaleString('en-US')} 数据加 ${money(BASIC.cash)} × 传奇档的档位价，一级比一级贵 ${pct(BASIC.grow - 1)}。`,
  '',
  '### 装备',
  '',
  ...table(
    ['品质', '折合普通件数', '攻、防位置的主属性', '电机的极速'],
    QUALITY.map((q, i) => [q, 3 ** i, `+${pct(MAIN[i])}`, `+${x(MOTOR[i])} m/s`]),
  ),
  ...table(
    ['档', '这一档的内容掉什么', '强化上限', '一个位置从上一档的上限强到这里'],
    CLASS_NAMES.map((c, i) => [c, drop(DROPS[i]), CAP[i], money(levels(i))]),
  ),
  `强化每级让这个位置的主属性 +${x(PER_LEVEL * 100, 2)}%。掉的装备按 ${pct(USEFUL)} 用得上算。重洗一条词条 ${money(REROLL.cash)} × 档位价，同一件每洗一次贵 ${pct(REROLL.grow - 1)}。`,
  '',
];
