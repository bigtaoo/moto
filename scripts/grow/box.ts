// The test crates (docs/养成系统方案.md §5.2): three things in each, the player keeps one. The numbers are the
// game's own (src/lab/box/table.ts); how a player picks is a guess of this file's.

import { CARDS, CASH, DATA, EVERY, GEAR, PITY, SIDE_RACE } from '../../src/lab/box/table';
import { DEPT_AT } from '../../src/opens';
import { bonus, type Box, type Dept, give, type Gift, news, own, PRICE, type State, watchAd } from './model';

/** How often this player takes the cards. Of the rest, gear if there is any, else cash and data in turn. */
const TAKES_CARDS = 0.6;

interface Mine {
  toward: number;
  /** Cardboard ones with cards in since one had the ride's in use; the first of all has them (§3.3.273). */
  dry: number;
  opened: Record<Box, number>;
  seed: number;
}

/** Cards have somewhere to go; until then the third thing is half the money and half the data. */
const takesCards = (s: State): boolean => s.depts.some((d) => d.dir === 'mods' && d.open(s));

export const box: Dept = {
  dir: 'box',
  start(s) {
    // the race that opens this counts as one below: a crate with the second, and one three races after it
    s.at.box = {
      toward: EVERY - 1,
      dry: PITY - 1,
      opened: { paper: 0, iron: 0, safe: 0 },
      seed: s.who.perDay,
    } satisfies Mine;
  },
  open: (s) => s.cups >= (DEPT_AT.box ?? 0),
  race(s, r) {
    const m = own<Mine>(s, 'box');
    m.toward += r.share === 0.5 ? SIDE_RACE : r.share; // as src/lab/box/rules.ts
    if (m.toward < EVERY) return;
    m.toward -= EVERY;
    give(s, '箱子', { box: 'paper' });
  },
  take(s, g) {
    if (!g.box) return;
    const m = own<Mine>(s, 'box');
    m.opened[g.box]++;
    if (g.box !== 'paper') news(s, g.box === 'iron' ? '第一个铁箱' : '第一个保险箱');
    const size = CARDS[g.box] / CARDS.paper;
    const cash = CASH * size * PRICE[s.cls];
    const data = DATA * size;
    const withCards = takesCards(s);
    // what the 12% found on its own is ./mods.ts's to know: the pity here is every tenth, a little more than the game's
    const owed = withCards && g.box === 'paper' && ++m.dry >= PITY;
    if (owed) m.dry = 0;
    const u = s.rng();
    const cards: Gift = withCards
      ? { cards: CARDS[g.box] + Math.round(bonus(s).cards), mine: owed }
      : { cash: cash / 2, data: Math.round(data / 2) };
    const gear: Gift | undefined = GEAR[g.box] && s.has.has('gear') ? { gear: GEAR[g.box], cls: g.cls } : undefined;
    if (watchAd(s, 'box_all')) {
      // all three: the cards, and two of the rest, the gear in the place of one of them
      give(s, '箱子', { ...cards, ...gear, ...(gear && u < 0.5 ? { data } : { cash }) });
      if (!gear) give(s, '箱子', { data });
      return;
    }
    let pick: Gift;
    if (u < TAKES_CARDS) pick = cards;
    else if (gear) pick = gear;
    else if (u < (1 + TAKES_CARDS) / 2) pick = { cash };
    else pick = { data };
    give(s, '箱子', pick);
  },
};
