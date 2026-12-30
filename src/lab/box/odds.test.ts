// P12: what the page says a crate has is what crates have. Thousands of them are opened with `draw`, each with a seed of
// its own, and counted against ./odds.ts; and the numbers that need no counting are held to the tables.
import { describe, expect, it } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { type BoxKind, type CardId, coreOf, part } from '../core/state';
import { unpack } from '../gear/piece';
import { SETS, SLOTS } from '../gear/table';
import { MOST_STARS, STAR_CARDS } from '../mods/stars';
import { type Bay, bayOf, type Thing } from './bay';
import { draw, type Env, pool, rideCard } from './draw';
import { oddsOf, owedIn, whoseOdds } from './odds';
import { bench, take } from './rules';
import { PITY } from './table';

const N = 6000;
/** Five standard deviations of a count over `n`: a red here is a wrong number, not bad luck. */
const near = (p: number, n: number): number => 5 * Math.sqrt((p * (1 - p)) / n) + 1e-9;

const fill = (s: Save, ids: readonly CardId[]): void => {
  part(s, 'mods').stars = Object.fromEntries(ids.map((id) => [id, MOST_STARS]));
};
/** One crate behind it: the first there is goes by a rule of its own (§3.3.273). */
const career = (f: (s: Save, b: Bay) => void = () => {}): Save => {
  const s = parseSave(null);
  bayOf(s).no = 1;
  f(s, bayOf(s));
  return s;
};
const OPEN: Env = { cards: true, extra: 0 };
const ALL: Env = { cards: true, extra: 2, gear: true, crew: ['m0', 'm3', 'm5'] };

const CAREERS: [string, Save, Env][] = [
  ['a new one', career(), OPEN],
  ['one that has opened none', career((_, b) => (b.no = 0)), OPEN],
  ['one with the mod bay shut', career(), { cards: false, extra: 0 }],
  ['one with the weapon it last rode with', career((_, b) => (b.arm = 'cone')), OPEN],
  [
    'one with a weapon packed and three rides',
    career((s) => {
      s.garage.owned = [0, 1, 2];
      s.garage.cur = 2;
      s.carry = 'bat';
    }),
    ALL,
  ],
  [
    'one whose ride is full',
    career((s, b) => {
      fill(s, ['r0']);
      b.arm = 'bat';
      b.dry = 30;
    }),
    ALL,
  ],
  ['one that is owed its ride', career((_, b) => (b.dry = PITY - 1)), ALL],
  [
    'one with everything full, its weapon in hand',
    career((s, b) => {
      fill(s, pool(s));
      b.arm = 'cone';
    }),
    { cards: true, extra: 0, gear: true },
  ],
  ['one with everything full and nothing in hand', career((s) => fill(s, pool(s))), OPEN],
  ...[1, 2, 3, 4, 5, 6].map((cls): [string, Save, Env] => [
    `one of licence class ${cls}`,
    career((s) => (s.reborn = cls)),
    ALL,
  ]),
];

/** `N` next crates of `kind`, as many careers alike but for the seed. */
function opened(s: Save, kind: BoxKind, env: Env): Thing[][] {
  const b = bayOf(s);
  return Array.from({ length: N }, (_, i) =>
    draw(s, { ...b, seed: 1000 + i * 7919, no: b.no && 1 + (i % 50) }, kind, env),
  );
}
const share = (all: Thing[][], ok: (t: Thing) => boolean): number => all.filter((x) => x.some(ok)).length / all.length;

describe.each(CAREERS)('%s', (_, s, env) => {
  it.each(['paper', 'iron', 'safe'] as const)('finds in a crate (%s) what the page says', (kind) => {
    const all = opened(s, kind, env);
    const odds = oddsOf(s, bayOf(s), kind, env);
    const close = (p: number, ok: (t: Thing) => boolean, what: string): void =>
      expect(Math.abs(share(all, ok) - p), `${what}: ${share(all, ok)} for ${p}`).toBeLessThan(near(p, N));

    // each thing as often, and as much of it, as said; and nothing besides
    const parts = [
      ['cards', odds.cards?.p ?? 0, (t: Thing) => t.n === odds.cards?.n],
      ['cash', odds.cash.p, (t: Thing) => t.cash === odds.cash.n],
      ['data', odds.data.p, (t: Thing) => t.data === odds.data.n],
      ['mix', odds.mix ? 1 : 0, (t: Thing) => t.cash === odds.mix?.cash && t.data === odds.mix.data],
      ['gear', odds.gear?.p ?? 0, (t: Thing) => t.n === odds.gear?.n],
    ] as const;
    for (const [is, p, amount] of parts) {
      close(p, (t) => t.is === is, is);
      expect(
        all.every((x) => x.every((t) => t.is !== is || amount(t))),
        is,
      ).toBe(true);
    }
    expect(parts.reduce((n, [, p]) => n + p, 0)).toBeCloseTo(3, 9);

    if (odds.cards) {
      const who = whoseOdds(s, bayOf(s), kind, env);
      expect(who.reduce((n, x) => n + x.p, 0)).toBeCloseTo(1, 9);
      for (const { id, p } of who) close(p, (t) => t.id === id, id);
      const said = new Set(who.map((x) => x.id));
      expect(all.every((x) => x.every((t) => !t.id || said.has(t.id)))).toBe(true);
    }
    if (odds.gear) {
      const got = all.map((x) => unpack(x.find((t) => t.is === 'gear')?.g));
      const part = (ok: (p: NonNullable<(typeof got)[number]>) => boolean): number =>
        got.filter((p) => p && ok(p)).length / N;
      expect(odds.gear.q.reduce((n, x) => n + x.p, 0)).toBeCloseTo(1, 9);
      for (const { q, p } of odds.gear.q) expect(Math.abs(part((x) => x.q === q) - p)).toBeLessThan(near(p, N));
      SLOTS.forEach((_, i) =>
        expect(Math.abs(part((x) => x.slot === i) - 1 / SLOTS.length)).toBeLessThan(near(1 / SLOTS.length, N)),
      );
      SETS.forEach((_, i) =>
        expect(Math.abs(part((x) => x.set === i) - 1 / SETS.length)).toBeLessThan(near(1 / SETS.length, N)),
      );
    }
  });
});

describe('the ride in use', () => {
  /** Cardboard crates until one has its cards, by opening them. */
  function until(s: Save): number {
    for (let n = 1; n <= PITY; n++) {
      const id = bench(s, OPEN)?.out.things.find((t) => t.is === 'cards')?.id;
      take(s, 1);
      if (id === rideCard(s)) return n;
    }
    return Infinity;
  }

  it('is never kept waiting longer than said, and the wait said is one that happens', () => {
    const waits = Array.from({ length: 300 }, (_, seed) => {
      const s = career((x, b) => {
        b.seed = seed;
        b.have.paper = PITY + 1;
        x.garage.owned = [0, 1, 2, 3, 4, 5]; // so many to deal to that some wait it out
      });
      expect(owedIn(s, bayOf(s), OPEN)).toBe(PITY);
      return until(s);
    });
    expect(Math.max(...waits)).toBe(PITY);
  });

  it('has the first crate ever, and no more than that for it (§3.3.273)', () => {
    let second = 0;
    for (let seed = 0; seed < 300; seed++) {
      const s = career((x, b) => {
        Object.assign(b, { seed, no: 0 });
        b.have.paper = 2;
        x.garage.owned = [0, 1, 2, 3, 4, 5];
      });
      const got = () => bench(s, OPEN)?.out.things.find((t) => t.is === 'cards');
      expect(owedIn(s, bayOf(s), OPEN)).toBe(1);
      expect(got()).toMatchObject({ id: rideCard(s), n: STAR_CARDS[0] }); // and enough of them for its star
      take(s, 1);
      expect(owedIn(s, bayOf(s), OPEN)).toBe(PITY);
      if (got()?.id === rideCard(s)) second++;
    }
    expect(second).toBeLessThan(200);
  });

  it('is owed as many crates less as have been opened, the one on the bench too', () => {
    const s = career((_, b) => {
      b.seed = 3;
      b.have.paper = 40;
    });
    for (let i = 0; i < 40; i++) {
      const id = bench(s, OPEN)?.out.things.find((t) => t.is === 'cards')?.id;
      const said = [owedIn(s, bayOf(s), OPEN), whoseOdds(s, bayOf(s), 'paper', OPEN)];
      if (id === rideCard(s)) expect(said[0]).toBe(PITY);
      take(s, 1);
      expect([owedIn(s, bayOf(s), OPEN), whoseOdds(s, bayOf(s), 'paper', OPEN)]).toEqual(said);
    }
  });

  it('is owed nothing once it is full, nor while there are no cards', () => {
    expect(owedIn(career(), bayOf(career()), { cards: false, extra: 0 })).toBeNull();
    const s = career((x) => fill(x, ['r0']));
    expect(owedIn(s, bayOf(s), OPEN)).toBeNull();
    // cards in hand for every star count as full
    const t = career((x) => void Object.assign(coreOf(x).cards, { r0: 424 }));
    expect(owedIn(t, bayOf(t), OPEN)).toBeNull();
  });
});
