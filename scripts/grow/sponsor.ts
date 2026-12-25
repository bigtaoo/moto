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
import { SLOT_AT } from '../../src/lab/archive/road';
import type { LabSave } from '../../src/lab/core/dept';
import { firstPrize } from '../../src/lab/sponsor/record';
import { DEPT_AT } from '../../src/opens';
import { level } from './archive';
import { bonus, type Dept, earn, give, news, own, type Race, type State, watchAd } from './model';

interface Mine {
  done: number[];
  deals: Deal[];
  /** Contracts drawn so far, and new ones put up today. */
  n: number;
  filled: number;
}

const first = (s: State): number => firstPrize({ div: s.div, tier: s.tier, endless: s.plus, reborn: s.cls } as LabSave);
const reps = (m: Mine): number => m.done.reduce((a, n) => a + repAt(n).lv, 0);

/** What the probe table does not have is a guess: the pan is in hand at one finish in five. */
const countsOf = (s: State, r: Race): Counts => ({
  cup: r.cup,
  place: r.place,
  kos: r.kos,
  shoves: r.shoves,
  near: r.near,
  chain: r.chain,
  grudge: r.grudge,
  pan: s.rng() < 0.2,
  falls: r.falls,
  ride: 0,
});

function fill(s: State, m: Mine): void {
  const slots = BOARD.slots + (level(s) >= SLOT_AT ? 1 : 0);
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
  open: (s) => s.cups >= (DEPT_AT.sponsor ?? 0),
  day(s) {
    const m = own<Mine>(s, 'sponsor');
    m.filled = 0;
    fill(s, m);
    // a short day has its idle hours twice: the tab is closed between visits
    const fills = s.who.perDay > 20 ? 1 : 2;
    const one = idlePay(first(s), IDLE.hours + bonus(s).idleH, reps(m));
    for (let i = 0; i < fills; i++) earn(s, '挂机', one * (watchAd(s, 'idle_double') ? 2 : 1));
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
