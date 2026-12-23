// The archive: the dummy's level (docs/养成系统方案.md §5.1). First numbers; the card that builds the department
// swaps them for its own settlement functions.

import { type Dept, give, news, own, PRICE, type Race, type State } from './model';

const FINISH = 40;
const PLACE = [60, 45, 35, 25, 20, 15, 10, 5];
const KO = 5;
const FALL = 3;
const COST = [40, 60, 80, 100, 130, 160, 200, 240];

/** From level `n` to the next. */
export const levelCost = (n: number): number => COST[n - 1] ?? Math.min(1200, 240 + (n - COST.length) * 40);

interface Mine {
  level: number;
  xp: number;
}
export const level = (s: State): number => (s.has.has('archive') ? own<Mine>(s, 'archive').level : 1);

const FIRST = [
  '',
  '',
  '免费橡皮鸡',
  '帽子',
  '4 级的卡',
  '购物车试驾',
  '免费路锥',
  '涂装',
  '僚机 Mate',
  '9 级的卡',
  '免费平底锅',
];

function reward(s: State, n: number): void {
  if (n <= 10) news(s, `等级路：${FIRST[n]}`);
  if (n === 4) give(s, '等级', { cards: 3, mine: true });
  else if (n === 9) give(s, '等级', { cards: 6, mine: true });
  else if (n <= 10) give(s, '等级', {});
  else if (n % 10 === 0) {
    give(s, '等级', { box: 'safe' });
    news(s, `等级路：${n} 级才有的`);
  } else if (n % 5 === 0) give(s, '等级', { box: 'iron' });
  else if (n % 3 === 0) give(s, '等级', { cash: 900 * PRICE[s.cls] });
  else if (n % 3 === 1) give(s, '等级', { cards: 4 });
  else give(s, '等级', { data: 40 });
}

export const xpOf = (r: Race): number =>
  (FINISH + PLACE[r.place - 1] + KO * Math.min(10, r.kos) + FALL * Math.min(8, r.falls)) *
  (r.kind === 'main' || r.kind === 'free' ? 1 : 0.5 * r.weight);

export const archive: Dept = {
  dir: 'archive',
  start(s) {
    s.at.archive = { level: 1, xp: 0 } satisfies Mine;
  },
  open: (s) => s.runs >= 1,
  race(s, r) {
    const m = own<Mine>(s, 'archive');
    m.xp += xpOf(r);
    while (m.xp >= levelCost(m.level)) {
      m.xp -= levelCost(m.level);
      m.level++;
      reward(s, m.level);
    }
  },
};
