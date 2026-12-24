// The crew: rivals signed once three scores are settled, two of them in support, all of them with stars
// (docs/养成系统方案.md §5.7), on the game's own numbers (src/lab/crew/table.ts, G13). Hiring the wingman is the
// pit's sink and older than the lab: it is left out here, and so is what he does on the road.

import {
  CREW,
  CUP_CARDS,
  cardOf,
  MATE,
  MATE_AT,
  RIVALS,
  RODE_CARDS,
  SETTLED,
  SIGN_CASH,
  SUPPORT,
  WELCOME,
} from '../../src/lab/crew/table';
import { STAR_CARDS } from '../../src/lab/mods/stars';
import { STAR_CASH } from '../../src/lab/mods/table';
import type { Add } from '../../src/lab/core/dept';
import { DEPT_AT } from '../../src/opens';
import { level } from './archive';
import { mods, starsOf } from './mods';
import { type Buy, type Dept, news, own, PRICE, type State } from './model';

const OPENS = DEPT_AT.crew ?? 14;
/** Measured on the game's feuds (docs/轮次/3.3.181-190.md, G13): one is settled about every twenty cup races.
 *  A cup is four, and a player hires the wingman for one in three. */
const FEUD = 1 / 20;
const CUP = 4;
const HIRES = 1 / 3;

interface Mine {
  /** Who is in, by rider id, 0 for Mate: ./mods.ts deals the boxes' cards out to them as well. */
  ids: number[];
  feuds: number[];
  cups: number;
}
const crewAt = (s: State): Mine => own<Mine>(s, 'crew');
const worth = (a: Add): number => (a.attack ?? 0) + (a.defence ?? 0) + (a.top ?? 0) + (a.push ?? 0);
/** The two in support: whoever adds the most to what wins races. */
export const support = (m: { ids: number[] }): number[] =>
  m.ids
    .filter((id) => id !== MATE)
    .sort((a, b) => worth(SUPPORT[b]) - worth(SUPPORT[a]))
    .slice(0, 2);
const total = (s: State, key: 'attack' | 'defence' | 'top' | 'cash' | 'data'): number =>
  support(crewAt(s)).reduce((n, id) => n + ((SUPPORT[id][key] ?? 0) * starsOf(s, cardOf(id))) / 1000, 0);
const card = (s: State, id: number, n: number): void => {
  const { cards } = mods(s);
  cards[cardOf(id)] = (cards[cardOf(id)] ?? 0) + n;
};
const nextSign = (m: Mine): number => SIGN_CASH[Math.min(SIGN_CASH.length - 1, m.ids.filter((id) => id).length)];

export const crew: Dept = {
  dir: 'crew',
  start(s) {
    s.at.crew = { ids: [], feuds: CREW.map(() => 0), cups: 0 } satisfies Mine;
  },
  open: (s) => s.cups >= OPENS && s.has.has('mods'),
  race(s, r) {
    const m = crewAt(s);
    if (level(s) >= MATE_AT && !m.ids.includes(MATE)) {
      m.ids.push(MATE);
      card(s, MATE, WELCOME);
      news(s, '队员 m0');
    }
    if (r.kind !== 'main') return;
    if (s.rng() < FEUD) {
      const id = RIVALS[Math.floor(s.rng() * RIVALS.length)];
      if (++m.feuds[id] === SETTLED) news(s, `合同 ${cardOf(id)}`);
    }
    // a cup of one race pays no cards, and a cup it broke off is over (`cup`, src/lab/crew/rules.ts)
    if (r.one) {
      m.cups -= m.cups % CUP;
      return;
    }
    if (++m.cups % CUP) return;
    // the ones worth a card are the ones worth chasing: the two in support, while they still want any
    const first = support(m);
    const want = [...first, ...m.ids.filter((id) => id && !first.includes(id))].filter(
      (id) => starsOf(s, cardOf(id)) <= STAR_CARDS.length,
    );
    for (const id of want.slice(0, CUP_CARDS)) card(s, id, 1);
    if (m.ids.length && s.rng() < HIRES) card(s, want[2] ?? want[0] ?? m.ids[0], RODE_CARDS);
  },
  power: (s) => ({ atk: total(s, 'attack'), def: total(s, 'defence'), top: total(s, 'top') }),
  bonus: (s) => ({ cash: total(s, 'cash'), data: total(s, 'data') }),
  buys(s) {
    const m = crewAt(s);
    const out: Buy[] = [];
    const id = RIVALS.find((x) => m.feuds[x] >= SETTLED && !m.ids.includes(x));
    if (id)
      out.push({
        sink: '签队员',
        cash: nextSign(m) * PRICE[s.cls],
        power: support(m).length < 2 && worth(SUPPORT[id]) > 0,
        rank: 1,
        goal: true,
        take: () => {
          m.ids.push(id);
          card(s, id, WELCOME);
          news(s, `队员 ${cardOf(id)}`);
        },
      });
    for (const x of m.ids) {
      const at = starsOf(s, cardOf(x)) - 1;
      if (at >= STAR_CARDS.length || (mods(s).cards[cardOf(x)] ?? 0) < STAR_CARDS[at]) continue;
      const inUse = support(m).includes(x);
      out.push({
        sink: '队员升星',
        cash: STAR_CASH[at] * PRICE[s.cls],
        power: inUse && worth(SUPPORT[x]) > 0,
        rank: inUse ? 0 : 1,
        take: () => {
          mods(s).cards[cardOf(x)] -= STAR_CARDS[at];
          mods(s).stars[cardOf(x)] = at + 2;
          news(s, `队员 ${at + 2} 星`);
        },
      });
    }
    return out;
  },
  /** Everyone's signature and stars, at the class most of them are had in. */
  room: (_, cls) => ({
    签队员: cls === 1 ? SIGN_CASH.reduce((a, b) => a + b, 0) * PRICE[1] : 0,
  }),
  left(s) {
    const m = crewAt(s);
    const n = m.ids.filter((id) => id).length;
    const signs = SIGN_CASH.slice(n).reduce((a, b) => a + b, 0);
    const stars = CREW.reduce(
      (sum, id) => sum + STAR_CASH.slice(starsOf(s, cardOf(id)) - 1).reduce((a, b) => a + b, 0),
      0,
    );
    return (signs + stars) * PRICE[s.cls];
  },
};
