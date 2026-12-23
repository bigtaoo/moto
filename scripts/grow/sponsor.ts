// Sponsors: idle income, contracts, six reputations (docs/养成系统方案.md §5.5). First numbers.

import { level } from './archive';
import { PRIZE as FINISH_PRIZE } from '../../src/sim/config';
import { cellPrize } from './licence';
import { bonus, type Dept, earn, give, news, own, PRIZE, type State } from './model';

/** Share of the current division's first prize an hour away pays, and the hours it piles up for. */
const IDLE = { share: 0.04, hours: 8, perRep: 0.02 };
const BOARD = { slots: 3, more: 30, perDay: 6 };
/** Races a contract takes, and what it pays: this share of a first prize. One in three has an iron box. */
const CONTRACT = { races: 6, pays: 0.8, box: 0.33 };
const REP = 10;
/** The class each of the six signs in. */
const FROM = [0, 0, 1, 2, 3, 4];

interface Mine {
  rep: number[];
  done: number[];
  toward: number;
  today: number;
}

const first = (s: State): number => FINISH_PRIZE[0] * cellPrize(s.div, s.tier) * PRIZE[s.cls];
const signed = (s: State): number[] => FROM.flatMap((c, i) => (c <= s.cls ? [i] : []));

export const sponsor: Dept = {
  dir: 'sponsor',
  start(s) {
    s.at.sponsor = { rep: FROM.map(() => 0), done: FROM.map(() => 0), toward: 0, today: 0 } satisfies Mine;
  },
  open: (s) => s.runs >= 12,
  day(s) {
    const m = own<Mine>(s, 'sponsor');
    m.today = 0;
    const cap = IDLE.hours + bonus(s).idleH;
    // a short day has its idle hours twice: the tab is closed between visits
    const fills = s.who.perDay > 20 ? 1 : 2;
    earn(s, '挂机', first(s) * IDLE.share * cap * fills * (1 + IDLE.perRep * m.rep.reduce((a, b) => a + b, 0)));
  },
  race(s, r) {
    const m = own<Mine>(s, 'sponsor');
    for (const i of signed(s)) news(s, `赞助商 ${i + 1}`);
    const slots = BOARD.slots + (level(s) >= BOARD.more ? 1 : 0);
    m.toward += r.weight * slots;
    while (m.toward >= CONTRACT.races * slots * 0.5 && m.today < BOARD.perDay) {
      m.toward -= CONTRACT.races * slots * 0.5;
      m.today++;
      const i = signed(s).sort((a, b) => m.rep[a] - m.rep[b] || m.done[b] - m.done[a])[0];
      m.done[i]++;
      if (m.rep[i] < REP && m.done[i] > m.rep[i]) {
        m.rep[i]++;
        m.done[i] = 0;
      }
      give(s, '合同', { cash: first(s) * CONTRACT.pays, box: s.rng() < CONTRACT.box ? 'iron' : undefined });
    }
    if (m.today >= BOARD.perDay) m.toward = 0;
  },
  lines(s) {
    const m = own<Mine>(s, 'sponsor');
    return [{ name: '赞助声望（级）', done: m.rep.reduce((a, b) => a + b, 0), of: FROM.length * REP }];
  },
};
