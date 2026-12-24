// The mod shop: stars on rides, weapons and crew, and plating past them (docs/养成系统方案.md §5.3). The stars are the
// game's own numbers (src/lab/mods).

import { cardOf } from '../../src/lab/crew/table';
import { SPARE } from '../../src/lab/box/table';
import { MOST_PLATES, STAR_CARDS } from '../../src/lab/mods/stars';
import { PLATE as PLATES, RIDES, STAR_CASH, WEAPON_STAR } from '../../src/lab/mods/table';
import { DEPT_AT } from '../../src/opens';
import { garage, NEW_RIDES, NEW_WEAPONS } from './garage';
import { type Buy, type Dept, earn, news, own, PRICE, type State } from './model';

export { STAR_CARDS, STAR_CASH };
/** What a star is worth on the average ride, permille and thousandths of a m/s: the later rides are taken at it. */
const MEAN = {
  defence: RIDES.reduce((n, r) => n + r.defence, 0) / RIDES.length,
  top: RIDES.reduce((n, r) => n + r.top, 0) / RIDES.length,
};
/** For the tables in the docs (docs/tools/growTables.ts): a weapon's attack and a ride's defence, and its m/s. */
export const PER_STAR = WEAPON_STAR / 1000;
export const TOP_PER_STAR = MEAN.top / 1000;
/** Plating (G22): cards a layer, its price in class D, what each layer puts on the price, and what one is worth. */
export const PLATE = { cards: PLATES.cards, cash: PLATES.cash, grow: PLATES.grows, gain: PLATES.adds / 1000 };
/** Share of the cards that are for the ride or the weapon in use. */
export const FOR_CURRENT = 0.12;

interface Mine {
  stars: Record<string, number>;
  cards: Record<string, number>;
  plates: Record<string, number>;
  /** All cards ever landed. */
  total: number;
}
export const mods = (s: State): Mine => own<Mine>(s, 'mods');
export const starsOf = (s: State, id: string): number => (s.has.has('mods') ? (mods(s).stars[id] ?? 1) : 1);

/** The rides and weapons there are now, with the class each unlocked in. */
function items(s: State): [string, number][] {
  const g = garage(s);
  const m = mods(s);
  const key = g.rides + 10 * g.newRides + 1e5 * g.weapons + 1000 * s.cls;
  const kept = lists.get(m);
  if (kept?.key === key) return kept.list;
  const out: [string, number][] = [];
  for (let i = 0; i < 6; i++) if (i <= g.rides) out.push([`r${i}`, 0]);
  for (let i = 0; i < 7; i++) out.push([`w${i}`, 0]);
  if (s.has.has('rides')) {
    NEW_RIDES.forEach((c, i) => {
      if (i < g.newRides) out.push([`r${6 + i}`, c]);
    });
    NEW_WEAPONS.forEach((c, i) => {
      if (7 + i < g.weapons) out.push([`w${7 + i}`, c]);
    });
  }
  lists.set(m, { key, list: out });
  return out;
}
/** What a box can have cards of: those, and whoever is in the crew. Their stars are ./crew.ts's to sell. */
const takers = (s: State): [string, number][] => {
  const { ids } = s.has.has('crew') ? (s.at.crew as { ids: number[] }) : { ids: [] };
  return ids.length ? [...items(s), ...ids.map((id): [string, number] => [cardOf(id), 0])] : items(s);
};
/** The list above as it was last built: it changes a few dozen times in a life and is read at every step. */
const lists = new WeakMap<Mine, { key: number; list: [string, number][] }>();

/** The stars past the first of the ride furthest along, and what one of them is worth. */
function best(of: Record<string, number>): { n: number; defence: number; top: number } {
  let at = '';
  for (const id in of) if (id[0] === 'r' && of[id] > (of[at] ?? 1)) at = id;
  return { ...(RIDES[Number(at.slice(1) || -1)] ?? MEAN), n: (of[at] ?? 1) - 1 };
}

const top = (of: Record<string, number>, kind: string, least: number): number => {
  let n = least;
  for (const id in of) if (id[0] === kind && of[id] > n) n = of[id];
  return n;
};

/** The ride and the weapon the player favours: the furthest along that still takes cards, plates and all. */
function current(s: State, open: [string, number][], kind: string): string | undefined {
  const m = mods(s);
  let best: string | undefined;
  let far = -1;
  for (const [id] of open) {
    if (id[0] !== kind) continue;
    const at = (m.stars[id] ?? 1) * 1e6 + (m.plates[id] ?? 0) * PLATE.cards + (m.cards[id] ?? 0);
    if (at > far) {
      far = at;
      best = id;
    }
  }
  return best;
}

/** Cards from star n (index n - 1) to the sixth. */
const TO_SIX = [...STAR_CARDS.map((_, i) => STAR_CARDS.slice(i).reduce((a, b) => a + b, 0)), 0];
const full = (m: Mine, id: string): boolean => (m.cards[id] ?? 0) >= TO_SIX[(m.stars[id] ?? 1) - 1];

export const modsDept: Dept = {
  dir: 'mods',
  start(s) {
    s.at.mods = { stars: {}, cards: {}, plates: {}, total: 0 } satisfies Mine;
  },
  open: (s) => s.cups >= (DEPT_AT.mods ?? 0),
  take(s, g) {
    if (!g.cards) return;
    const m = mods(s);
    m.total += g.cards;
    // a box holds one item's cards, a big one's come in threes
    const lots = Math.max(1, Math.round(g.cards / 13));
    for (let i = 0; i < lots; i++) {
      const n = Math.floor(g.cards / lots) + (i < g.cards % lots ? 1 : 0);
      const open = takers(s).filter(([id]) => !full(m, id));
      if (!open.length) {
        if (s.has.has('plating')) {
          const id = current(s, items(s), s.rng() < 0.5 ? 'r' : 'w');
          if (id) m.cards[id] = (m.cards[id] ?? 0) + n;
        } else earn(s, '多的卡', n * SPARE * PRICE[s.cls]);
        continue;
      }
      const mine = g.mine || s.rng() < FOR_CURRENT ? current(s, open, g.mine || s.rng() < 0.5 ? 'r' : 'w') : undefined;
      const id = mine ?? open[Math.floor(s.rng() * open.length)][0];
      m.cards[id] = (m.cards[id] ?? 0) + n;
    }
  },
  power(s) {
    const m = mods(s);
    const r = best(m.stars);
    const w = top(m.stars, 'w', 1) - 1;
    return {
      atk: PER_STAR * w + PLATE.gain * top(m.plates, 'w', 0),
      def: (r.defence / 1000) * r.n + PLATE.gain * top(m.plates, 'r', 0),
      top: (r.top / 1000) * r.n,
    };
  },
  buys(s) {
    const m = mods(s);
    const out: Buy[] = [];
    for (const [id, cls] of items(s)) {
      const at = (m.stars[id] ?? 1) - 1;
      if (at < STAR_CARDS.length) {
        if ((m.cards[id] ?? 0) < STAR_CARDS[at]) continue;
        out.push({
          sink: '升星',
          cash: STAR_CASH[at] * PRICE[cls],
          power: true,
          rank: 0,
          take: () => {
            m.cards[id] -= STAR_CARDS[at];
            m.stars[id] = at + 2;
            // the third star wakes a ride's or a weapon's trait, the fifth adds one (§5.3)
            if (at === 1 || at === 3) news(s, `${id} ${at + 2} 星的特性`);
            else news(s, `第一次 ${at + 2} 星`);
          },
        });
      } else if (s.has.has('plating') && (m.plates[id] ?? 0) < MOST_PLATES && (m.cards[id] ?? 0) >= PLATE.cards) {
        const n = m.plates[id] ?? 0;
        // a plate counts on the ride and the weapon in use alone
        const used = id === current(s, items(s), id[0]);
        out.push({
          sink: '镀层',
          cash: PLATE.cash * PRICE[s.cls] * PLATE.grow ** n,
          power: used,
          goal: used,
          rank: used ? 0 : 3,
          take: () => {
            m.cards[id] -= PLATE.cards;
            m.plates[id] = n + 1;
            news(s, '第一层镀层');
          },
        });
      }
    }
    return out;
  },
  left(s) {
    const m = mods(s);
    return items(s).reduce(
      (n, [id, cls]) => n + STAR_CASH.slice((m.stars[id] ?? 1) - 1).reduce((a, b) => a + b, 0) * PRICE[cls],
      0,
    );
  },
  lines(s) {
    const m = mods(s);
    const of = 13 + (s.has.has('rides') ? 11 : 0) + (s.has.has('crew') ? 8 : 0);
    const spent = Object.values(m.stars).reduce(
      (n, st) => n + STAR_CARDS.slice(0, st - 1).reduce((a, b) => a + b, 0),
      0,
    );
    return [{ name: '星级（卡）', done: spent, of: of * TO_SIX[0] }];
  },
};
