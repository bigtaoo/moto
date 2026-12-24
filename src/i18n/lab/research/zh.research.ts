import type { ResearchKey } from './en.research';

export const WORDS: Record<ResearchKey, string> = {
  // G07
  what: '摔跤、击倒、险过，都会变成碰撞数据。在这里把它们换成永久的数值。',
  first: '先去摔几跤，再随便挑一条线买第一级。',
  structure: '结构',
  drive: '动力',
  strike: '拍击',
  business: '经营',
  structureIs: '你和队友挨打更扛得住',
  driveIs: '跑得更快，最高到本档上限',
  strikeIs: '拍得更狠，翻滚时撞倒的范围更大',
  businessIs: '每场赚得更多',
  defence: '防御',
  accel: '加速',
  attack: '攻击',
  bowl: '滚撞范围',
  cash: '比赛奖金',
  idle: '赞助挂机上限（小时）',
  boxCards: '每箱多开的卡',
  layer: '第 {t} 层',
  step: '{line}第 {t} 层（{r}/5）',
  needLevels: '第 {t} 层：第 {u} 层再买 {n} 级',
  needClass: '第 {t} 层要求：{c}',
  later: '第 {a}–{b} 层随后面的执照开放',
  topMax: '极速已到本档上限，加速和操控还能继续涨。',
  done: '十五层全部完成',
  // G22
  basic: '基础研究',
  basicAt: '{n} 级',
  basicStep: '{line}：基础研究 {n} 级',
};
