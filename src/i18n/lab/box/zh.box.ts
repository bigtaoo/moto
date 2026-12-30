import type { BoxKey } from './en.box';

export const WORDS: Record<BoxKey, string> = {
  // G05
  what: '每个箱子里有三样东西，你带走一样。',
  first: '打开等着你的那个箱子。',
  paper: '纸箱',
  iron: '铁箱',
  safe: '保险箱',
  pick: '选一样带走',
  all: '三样全要',
  got: '到手了',
  open: '打开',
  next: '下一个箱子（{n}）',
  ready: '待开的箱子：{n}',
  left: '再跑 {n} 场得下一个箱子',
  how: '箱子从哪来',
  byRaces: '每 {n} 场一个，杯赛以外的比赛算得少一些',
  byCup: '杯赛前三',
  byTitle: '赛季冠军',
  mine: '在用',
  soon: '下一个解锁',
  // P12
  odds: '开箱概率',
  oddsNow: '下面是你现在的真实概率，会随着进度变化。',
  whose: '卡片是谁的',
  pity: '再开 {n} 个纸箱以内，必有一箱是「{name}」的卡。',
  pitySure: '下一个纸箱必定是「{name}」的卡。',
  quality: '装备品质',
  eachSlot: '{n} 个位置，每个 {p}',
  eachSet: '{n} 套装备，每套 {p}',
  // §3.3.273
  rideFit: '第 {n} 颗星装好了，你的车更耐打了。',
  armFit: '第 {n} 颗星装好了，打人更狠了。',
};
