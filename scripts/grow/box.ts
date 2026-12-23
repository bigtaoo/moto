// The test boxes (docs/养成系统方案.md §5.2): three things in each, the player keeps one. First numbers.

import { bonus, type Box, type Dept, give, type Gift, news, own, PRICE } from './model';

const CARDS: Record<Box, number> = { paper: 6, iron: 15, safe: 40 };
/** The cash and the data beside the cards, for a cardboard box in class D. */
const CASH = 500;
const DATA = 30;
/** Races a cardboard box takes; the first comes with the second race. */
const EVERY = 3;
/** How often this player takes the cards. Of the rest, gear if there is any, else cash and data in turn. */
const TAKES_CARDS = 0.6;

interface Mine {
  toward: number;
  opened: Record<Box, number>;
  seed: number;
}

export const box: Dept = {
  dir: 'box',
  start(s) {
    s.at.box = { toward: 1, opened: { paper: 0, iron: 0, safe: 0 }, seed: s.who.perDay } satisfies Mine;
  },
  open: (s) => s.runs >= 2,
  race(s, r) {
    const m = own<Mine>(s, 'box');
    m.toward += r.kind === 'main' || r.kind === 'free' ? 1 : r.weight;
    if (m.toward < EVERY) return;
    m.toward -= EVERY;
    give(s, '箱子', { box: 'paper' });
  },
  take(s, g) {
    if (!g.box) return;
    const m = own<Mine>(s, 'box');
    m.opened[g.box]++;
    if (g.box !== 'paper') news(s, g.box === 'iron' ? '第一个铁箱' : '第一个保险箱');
    const cards = CARDS[g.box];
    const size = cards / CARDS.paper;
    const u = s.rng();
    let pick: Gift;
    if (u < TAKES_CARDS) pick = { cards: cards + Math.round(bonus(s).cards) };
    else if (g.box !== 'paper' && s.has.has('gear')) pick = { gear: g.box === 'safe' ? 3 : 1, cls: g.cls };
    else if (u < (1 + TAKES_CARDS) / 2) pick = { cash: CASH * size * PRICE[s.cls] };
    else pick = { data: DATA * size };
    give(s, '箱子', pick);
  },
};
