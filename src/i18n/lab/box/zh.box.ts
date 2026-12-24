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
};
