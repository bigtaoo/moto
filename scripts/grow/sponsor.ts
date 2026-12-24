// The sponsors: idle money, contracts, six reputations (docs/养成系统方案.md §5.5), on the game's own terms
// (src/lab/sponsor/terms.ts, G08). The board is played as the game plays it; swaps are left out, they are for
// whoever is in a hurry.

import {
  BOARD,
  type Counts,
  type Deal,
  draw,
  EXTRA,
  goalOf,
  IDLE,
  idlePay,
  PAYS,
  REP_GIFT,
  repAt,
  signedAt,
  SPONSORS,
  starters,
  stepOf,
  TOP_REP,
} from '../../src/lab/sponsor/terms';
import { PRIZE as FINISH_PRIZE } from '../../src/sim/config';
import { level } from './archive';
import { cellPrize } from './licence';
import { bonus, type Dept, earn, give, news, own, PRIZE, type Race, type State } from './model';

/** The cup race that opens it (`DEPT_AT`, src/opens.ts), and the level that brings a fourth contract. */
const FROM = 8;
const FOURTH = 30;

interface Mine {
  done: number[];
  deals: Deal[];
  /** Contracts drawn so far, and new ones put up today. */
  n: number;
  filled: number;
}

const first = (s: State): number => FINISH_PRIZE[0] * cellPrize(s.div, s.tier) * PRIZE[s.cls];
const reps = (m: Mine): number => m.done.reduce((a, n) => a + repAt(n).lv, 0);

/** What the probe table does not have is guessed from what it has: a chain comes with a race full of
 *  knockdowns, one knockdown in ten is a grudge, and the pan is in hand at one finish in five. */
const countsOf = (s: State, r: Race): Counts => ({
  cup: r.kind === 'main',
  place: r.place,
  kos: r.kos,
  shoves: r.shoves,
  near: r.near,
  chain: s.rng() < r.kos / 20 ? 3 : 0,
  grudge: Math.round(r.kos / 10),
  pan: s.rng() < 0.2,
  falls: r.falls,
  ride: 0,
});

function fill(s: State, m: Mine): void {
  const slots = BOARD.slots + (level(s) >= FOURTH ? 1 : 0);
  while (m.deals.length < slots && m.filled < BOARD.perDay) {
    m.deals.push(draw(m.n++, m.deals, signedAt(s.cls), m.done, [0]));
    m.filled++;
  }
}

function pay(s: State, m: Mine, d: Deal): void {
  const was = repAt(m.done[d.s]).lv;
  m.done[d.s]++;
  const { lv } = repAt(m.done[d.s]);
  if (lv > was && (Object.values(REP_GIFT) as number[]).includes(lv)) news(s, `赞助商 ${d.s + 1}：声望 ${lv}`);
  give(s, '合同', {
    cash: first(s) * PAYS[d.z],
    box: d.x === 'iron' ? 'iron' : undefined,
    cards: d.x === 'cards' ? EXTRA.cards : undefined,
    mine: d.x === 'cards',
    data: d.x === 'data' ? EXTRA.data : undefined,
  });
}

export const sponsor: Dept = {
  dir: 'sponsor',
  start(s) {
    s.at.sponsor = { done: Array(SPONSORS).fill(0), deals: starters(), n: 0, filled: 0 } satisfies Mine;
  },
  open: (s) => s.runs >= FROM,
  day(s) {
    const m = own<Mine>(s, 'sponsor');
    m.filled = 0;
    fill(s, m);
    // a short day has its idle hours twice: the tab is closed between visits
    const fills = s.who.perDay > 20 ? 1 : 2;
    earn(s, '挂机', fills * idlePay(first(s), IDLE.hours + bonus(s).idleH, reps(m)));
  },
  race(s, r) {
    const m = own<Mine>(s, 'sponsor');
    for (const i of signedAt(s.cls)) news(s, `赞助商 ${i + 1}`);
    const c = countsOf(s, r);
    for (const d of m.deals) d.p += stepOf(d, c);
    for (const d of m.deals.filter((x) => x.p >= goalOf(x))) pay(s, m, d);
    m.deals = m.deals.filter((x) => x.p < goalOf(x));
    fill(s, m);
  },
  lines(s) {
    return [{ name: '赞助声望（级）', done: reps(own<Mine>(s, 'sponsor')), of: SPONSORS * TOP_REP }];
  },
};
