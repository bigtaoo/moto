// The archive: the dummy's level (docs/养成系统方案.md §5.1), on the game's own road (src/lab/archive/road.ts, G04).

import { BACK, costOf, type Gift, giftAt, newXp, standAt, xpOf as xpOfRace } from '../../src/lab/archive/road';
import { DEPT_AT } from '../../src/opens';
import { type Dept, give, news, own, PRICE, type Race, type State } from './model';

/** From level `n` to the next. */
export const levelCost = costOf;

interface Mine {
  xp: number;
  level: number;
}
export const level = (s: State): number => (s.has.has('archive') ? own<Mine>(s, 'archive').level : 1);

/** The cup race that opens it (`DEPT_AT`, src/opens.ts), and what the races before it are worth. */
const FROM = DEPT_AT.archive ?? 0;

/** What is lent, worn or opens something elsewhere: new to the player, and nothing the wallet counts. */
const named = (g: Gift): string | undefined =>
  g.free
    ? `免费带 ${g.free}`
    : g.cart
      ? '购物车试驾'
      : g.mate
        ? '僚机 Mate'
        : g.mark
          ? { slot: '第四个合同栏', gear: '装备栏 +10', title: '称号' }[g.mark]
          : g.look
            ? `${g.look.k === 'hat' ? '帽子' : '涂装'} ${g.look.i}`
            : undefined;

function reward(s: State, n: number): void {
  const g = giftAt(n, s.cls);
  const what = named(g);
  if (what) news(s, `等级路：${n} 级，${what}`);
  give(s, '等级', {
    cash: g.cash && g.cash * PRICE[s.cls],
    data: g.data,
    cards: g.cards,
    mine: n < 10,
    box: g.boxes?.iron ? 'iron' : undefined,
  });
  if (g.boxes?.safe) give(s, '等级', { box: 'safe' });
}

/** The rally and the tower hand over their length, and are a half of it here (src/lab/archive/rules.ts). */
export const xpOf = (r: Race): number => xpOfRace(r, r.kind === 'rally' || r.kind === 'tower' ? r.share / 2 : r.share);

export const archive: Dept = {
  dir: 'archive',
  start(s) {
    s.at.archive = { level: 1, xp: (FROM - 1) * BACK.before } satisfies Mine;
  },
  open: (s) => s.cups >= FROM,
  race(s, r) {
    const m = own<Mine>(s, 'archive');
    const xp = xpOf(r);
    m.xp += r.cup ? newXp(xp, standAt(m.xp).lv, s.cups) : xp;
    for (const to = standAt(m.xp).lv; m.level < to; ) reward(s, ++m.level);
  },
};
