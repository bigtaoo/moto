// G06: the mod bay's rules. Every star of every ride and weapon has to be a change in the block the race is
// given; the prices go up by the class; a star is paid for whole or not at all.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Save } from '../../meta';
import { parseSave } from '../../meta';
import { botInput } from '../../sim/bot';
import { type Build, CAPS, PLAIN } from '../../sim/build';
import { LAB_TOP } from '../../sim/classes';
import { TICK_HZ, WEAPON } from '../../sim/config';
import { VEHICLES } from '../../sim/ladder';
import { World } from '../../sim/world';
import { toBuild, total } from '../core/build';
import type { Adds } from '../core/dept';
import { CLASS_PRICE } from '../core/price';
import { type CardId, coreOf } from '../core/state';

const h = vi.hoisted(() => ({ events: [] as [string, object][] }));
vi.mock('../../funnel', () => ({ event: (name: string, more: object) => h.events.push([name, more]) }));

const { loadWords } = await import('../../i18n/lab');
const { addOf, canPlate, costOf, inUse, plate, plateAdd, plateCash, plateCost, raisable, raise, rules, starOf } =
  await import('./rules');
const { MOST_PLATES, MOST_STARS, platesOf, STAR_CARDS, starsOf } = await import('./stars');
const { fxOf } = await import('./arms');
const { isRide, ITEMS, numberOf, PLATE, RIDES, STAR_CASH, WEAPONS } = await import('./table');

const STARS = Array.from({ length: MOST_STARS - 1 }, (_, i) => i + 2);
const LOTS = Object.fromEntries(ITEMS.map((id) => [id, 999]));
interface Has {
  cash?: number;
  cards?: object;
  stars?: unknown;
  plates?: unknown;
  carry?: string | null;
  cur?: number;
  owned?: number[];
  reborn?: number;
}
const make = ({
  cash = 1e6,
  cards = LOTS,
  stars,
  plates,
  carry = null,
  cur = 0,
  owned = RIDES.map((_, i) => i),
  reborn = 6,
}: Has = {}): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      races: 30,
      cash,
      carry,
      reborn,
      garage: { owned, cur },
      lab: { core: { cards }, ...(stars === undefined ? {} : { mods: { stars, plates } }) },
    }),
  );
/** The save with `id` in use at `n` stars. */
const using = (id: CardId, n: number): Save =>
  make({ stars: { [id]: n }, ...(isRide(id) ? { cur: numberOf(id) } : { carry: WEAPONS[numberOf(id)].kind }) });
const block = (save: Save) => toBuild(total([rules.add?.(save, 0) as Adds]), 0, 1000);
/** What the block says of blows with weapon `id`. */
const dealtBy = (b: Build, id: CardId): number => b.arms?.[WEAPONS[numberOf(id)].kind]?.dealt ?? b.dealt;

/** Whether a race with `build` goes another way for the player than one with the plain block, in a few seeds, on every division's road (ice and leaves are not on the first). */
const tells = (vehicle: number, build: Build): boolean =>
  [1, 2, 3, 4, 5, 6].some((seed) => {
    const [a, b] = [PLAIN, build].map((x) => new World({ seed, div: seed % 5, vehicle, build: x }));
    while (!a.over && a.tick < 90 * TICK_HZ) {
      for (const w of [a, b]) {
        botInput(w, 1, true);
        // the bot only swings at who is well in reach, and never winds up: some of a player's blows are neither
        w.input.charge = w.tick % 90 < 30;
        if (w.tick % 90 === 60) w.input.attack = true;
        w.step();
        w.events.length = 0;
      }
      const [p, q] = [a.player, b.player];
      if (p.x !== q.x || p.z !== q.z || p.weapon !== q.weapon || p.spare !== q.spare) return true;
      // G17: a hit point back sooner, a duck pumped up again sooner
      if (p.hp !== q.hp || p.own?.wait !== q.own?.wait) return true;
      if (a.riders.some((r, i) => r.x !== b.riders[i].x)) return true;
    }
    return false;
  });

beforeEach(() => {
  h.events.length = 0;
});

describe('the table', () => {
  it('is of the rides and the weapons there are, each with the knack it was sold with', () => {
    expect(RIDES.map((r) => r.perk)).toEqual(VEHICLES.map((v) => v.perk));
    expect(WEAPONS.map((x) => x.kind).sort()).toEqual(Object.keys(WEAPON).sort());
    expect(ITEMS).toHaveLength(24);
    for (const r of RIDES) expect(r.second).not.toBe(r.perk);
  });

  it('is a quarter more defence on the average ride, a quarter more attack, and 1.0 m/s at most', () => {
    const six = ITEMS.map((id) => addOf(id, MOST_STARS));
    const rides = six.slice(0, RIDES.length);
    expect(rides.reduce((n, a) => n + (a.defence ?? 0), 0) / rides.length).toBe(250);
    for (const a of six.slice(RIDES.length)) expect(a).toEqual({ packed: 250 });
    expect(Math.max(...rides.map((a) => a.top ?? 0))).toBe(LAB_TOP[0]);
  });

  it('leaves room under the caps of steering, getting up to speed and the knack', () => {
    for (const r of RIDES.map((_, i) => addOf(`r${i}`, MOST_STARS))) {
      expect(r.steer ?? 0).toBeLessThan(CAPS.steer - 1000);
      expect(r.accel ?? 0).toBeLessThan(CAPS.accel - 1000);
      for (const k of Object.values(r.knack ?? {})) expect(k).toBeLessThan(CAPS.knack - 1000);
    }
  });
});

describe('what a star does', () => {
  it.each(ITEMS)('%s: every star is another block in the race', (id) => {
    for (const to of STARS) {
      const [was, is] = [block(using(id, to - 1)), block(using(id, to))];
      if (isRide(id)) {
        expect(is.taken, `${to}`).toBeLessThan(was.taken);
        expect(is.top, `${to}`).toBeGreaterThan(was.top);
        expect((is.knack[RIDES[numberOf(id)].perk] ?? 1000) > 1000).toBe(to >= 3);
        expect(is.perk2).toBe(to >= 5 ? RIDES[numberOf(id)].second : null);
      } else {
        // G17: that weapon's blows, and no others
        expect(dealtBy(is, id), `${to}`).toBeGreaterThan(dealtBy(was, id));
        expect(is.dealt).toBe(was.dealt);
        const kind = WEAPONS[numberOf(id)].kind;
        expect(Object.keys(is.arms ?? {})).toEqual([kind]);
        expect(is.arms?.[kind]?.fx).toEqual(fxOf(kind, to));
      }
    }
  });

  it('adds up: the steps come to the whole', () => {
    for (const id of ITEMS) {
      const [sum, whole] = [total(STARS.map((n) => starOf(id, n))), total([addOf(id, MOST_STARS)])];
      expect(sum, id).toEqual(whole);
    }
  });

  it.each(RIDES.map((r, i) => [r.perk, i] as const))('%s: the third and the fifth star show on the road', (_, i) => {
    const { knack } = toBuild(total([addOf(`r${i}`, 3)]), 0, 1000);
    expect(tells(i, { ...PLAIN, knack }), 'third').toBe(true);
    expect(tells(i, { ...PLAIN, perk2: RIDES[i].second }), 'fifth').toBe(true);
  });

  it('counts for the ride ridden and the weapon packed, nothing else', () => {
    const stars = { r1: 6, r2: 3, w0: 6, w1: 2 };
    // G17: a weapon's stars go with it whether it is packed or picked up; only one is in the power, the packed one or,
    // with none packed, the best (§3.3.207)
    const arms = { pan: { attack: 250, fx: fxOf('pan', 6) }, bat: { attack: 50, fx: {} } };
    expect(rules.add?.(make({ stars }), 0)).toEqual({ packed: 250, arms });
    expect(rules.add?.(make({ stars, cur: 2, carry: 'bat' }), 0)).toEqual({ ...addOf('r2', 3), packed: 50, arms });
    expect(inUse(make({ cur: 4, carry: 'foam' }))).toEqual(['r4', 'w6']);
    // G17: the race says which ride it is raced on (one lent for an ad), and a shift takes no weapon along
    const s = make({ stars, cur: 2, carry: 'bat' });
    expect(rules.add?.(s, 0, { chase: false, ride: 1 })).toEqual({ ...addOf('r1', 6), packed: 50, arms });
    expect(rules.add?.(s, 0, { chase: true, ride: 2 })).toEqual({ ...addOf('r2', 3), arms });
  });

  it('§3.3.207: does not lose the weapon from the power when a race has used it up', () => {
    // the career takes the packed one back after every race; the page counted the player weaker for it
    const stars = { w0: 6, w1: 2, w2: 6 };
    const best = addOf('w0', 6).packed;
    const shown = (s: Save) => rules.add?.(s, 0)?.packed;
    for (const carry of ['pan', 'bat', null])
      expect(shown(make({ stars, carry })) ?? 0).toBe(carry === 'bat' ? 50 : best);
    // of two as good, the one last ridden with
    const s = make({ stars });
    expect(inUse(s)).toEqual(['r0', 'w0']);
    s.lab.box = { arm: WEAPONS[2].kind };
    expect(inUse(s)).toEqual(['r0', 'w2']);
    // the one held at the line was picked up on the road: no reason to be weaker
    s.lab.box = { arm: 'bat' };
    expect(inUse(s)).toEqual(['r0', 'w0']);
    // a weapon of a class not reached is not the player's, and a race takes what is packed
    expect(inUse(make({ stars: { w7: 6, w0: 2 }, reborn: 0 }))).toEqual(['r0', 'w0']);
    expect(inUse(s, { chase: false, ride: 0 })).toEqual(['r0']);
    expect(inUse(make())).toEqual(['r0']);
  });

  it('is nothing for a thing the table does not have', () => {
    expect(addOf('r12', 4)).toEqual({});
    expect(addOf('w12', 4)).toEqual({});
  });
});

describe('the price', () => {
  it('goes up by the class the thing unlocked in, and by the star', () => {
    for (const id of ITEMS)
      for (const to of STARS)
        CLASS_PRICE.forEach((x, cls) => {
          const { cash = 0, cards } = costOf(id, to, cls);
          expect(Math.abs(cash / (STAR_CASH[to - 2] * x) - 1), `${id} ${to} ${cls}`).toBeLessThan(0.05);
          expect(cards).toEqual({ [id]: STAR_CARDS[to - 2] });
          if (to > 2) expect(cash).toBeGreaterThan(costOf(id, to - 1, cls).cash as number);
        });
    expect(STARS.map((to) => costOf('r1', to).cash)).toEqual([400, 1500, 5000, 15000, 40000]);
  });

  it('is taken whole, and the star is in the save', () => {
    const s = make({ cash: 500, cards: { r1: 5 } });
    expect(raise(s, 'r1')).toBe(true);
    expect([s.cash, coreOf(s).cards.r1, starsOf(s, 'r1')]).toEqual([100, 1, 2]);
    expect(h.events).toContainEqual(['star_up', { id: 'r1', to: 2, cash: 400, cards: 4 }]);
    expect(starsOf(parseSave(JSON.stringify(s)), 'r1')).toBe(2);
    // one card and a hundred dollars are not another
    expect(raise(s, 'r1')).toBe(false);
    expect([s.cash, coreOf(s).cards.r1, starsOf(s, 'r1')]).toEqual([100, 1, 2]);
  });

  it.each([
    ['a card short', { cash: 400, cards: { r1: 3 } }],
    ['a dollar short', { cash: 399, cards: { r1: 4 } }],
    ['not in the garage', { cash: 400, cards: { r1: 4 }, owned: [0] }],
    ['at six stars', { stars: { r1: 6 } }],
  ])('is not taken %s', (_, has) => {
    const s = make(has);
    expect(raisable(s, 'r1')).toBe(false); // looking at it fills the ledger's empty places in
    const was = JSON.stringify(s);
    expect(raise(s, 'r1')).toBe(false);
    expect(JSON.stringify(s)).toBe(was);
    expect(h.events).toEqual([]);
  });

  it('takes one thing all the way up', () => {
    const s = make({ cash: 61_900, cards: { w3: 424 } });
    for (const to of STARS) {
      expect(raise(s, 'w3')).toBe(true);
      expect(starsOf(s, 'w3')).toBe(to);
    }
    expect(raise(s, 'w3')).toBe(false);
    expect(s.cash).toBe(0);
    expect(coreOf(s).cards.w3 ?? 0).toBe(0);
  });
});

describe('what the lab is told', () => {
  it('the dot is how many things can be raised now', () => {
    expect(rules.dot?.(make(), 0)).toBe(24);
    // class D has none of the licence classes' weapons
    expect(rules.dot?.(make({ reborn: 0 }), 0)).toBe(19);
    expect(rules.dot?.(make({ owned: [0, 1], reborn: 0 }), 0)).toBe(9);
    expect(rules.dot?.(make({ cards: { r0: 4, r1: 3, w2: 19 }, stars: { w2: 2 } }), 0)).toBe(1);
    expect(rules.dot?.(make({ cash: 399 }), 0)).toBe(0);
    const all = Object.fromEntries(ITEMS.map((id) => [id, 6]));
    // G22: plates have a dot too, but of what is in use alone: the rest would hold it lit for ever
    expect(rules.dot?.(make({ stars: all }), 0)).toBe(2);
    expect(rules.dot?.(make({ stars: all, carry: 'pan' }), 0)).toBe(2);
    expect(rules.dot?.(make({ stars: all, cards: { r0: PLATE.cards - 1, r1: 999 } }), 0)).toBe(0);
  });

  it('the steps are the next stars of what is in use, the cheaper first', async () => {
    await loadWords('mods', 'en');
    const steps = rules.next?.(make({ cur: 1, carry: 'pan', stars: { r1: 3 }, cards: {} }), 0) ?? [];
    expect(steps.map((s) => s.key)).toEqual(['w0.2', 'r1.4']);
    expect(steps.map((s) => s.name())).toEqual(['Packed weapon: star 2', 'Shopping Cart: star 4']);
    expect(steps[1]).toMatchObject({ cost: costOf('r1', 4), add: starOf('r1', 4), open: true });
    const s = make({ stars: { r0: 6 }, plates: { r0: 3 } });
    const [p, none] = rules.next?.(s, 0) ?? [];
    expect(p).toMatchObject({ key: 'r0.p4', cost: plateCost(s, 'r0', 4), add: plateAdd('r0'), open: true });
    expect(p.name()).toMatch(/: plate 4$/);
    expect(none).toBeUndefined();
  });

  it('a save with anything in the stars’ place is a save with one star each', () => {
    for (const stars of [undefined, null, 7, 'x', [], { r0: 'x', r1: -3, w0: null, zz: 9 }]) {
      const s = make({ stars, carry: 'pan' });
      expect(rules.add?.(s, 0)).toEqual({});
      expect(raise(s, 'r0')).toBe(true);
      expect(starsOf(s, 'r0')).toBe(2);
    }
  });
});

describe('plates (G22)', () => {
  const full = { r1: 6, w0: 6, m1: 6 };

  it('cost forty cards and four thousand in class D, by the player’s own class, a seventh more each time', () => {
    const s = make({ reborn: 0 });
    expect([1, 2, 3].map((n) => plateCash(s, n))).toEqual([4000, 4600, 5290]);
    expect(plateCost(s, 'r1', 1)).toEqual({ cash: 4000, cards: { r1: 40 } });
    CLASS_PRICE.forEach((x, reborn) => {
      expect(plateCash(make({ reborn }), 1) / 4000 / x).toBeCloseTo(1, 1);
    });
  });

  it('have a price that is a whole number a save can hold, dearer each time, up to the last', () => {
    const s = make();
    let was = 0;
    for (let n = 1; n <= MOST_PLATES; n++) {
      const cash = plateCash(s, n);
      expect(Number.isSafeInteger(cash), String(n)).toBe(true);
      expect(cash).toBeGreaterThan(was);
      was = cash;
    }
    for (const n of [MOST_PLATES + 1, 1e9, Number.MAX_VALUE]) expect(Number.isSafeInteger(plateCash(s, n))).toBe(true);
  });

  it('go on what has six stars, paid whole, and are in the save', () => {
    const s = make({ cash: 100_000, cards: { r1: 85 }, stars: full, reborn: 0 });
    expect(plate(s, 'r1')).toBe(true);
    expect([s.cash, coreOf(s).cards.r1, platesOf(s, 'r1')]).toEqual([96_000, 45, 1]);
    expect(h.events).toContainEqual(['plate_up', { id: 'r1', to: 1, cash: 4000, cards: 40 }]);
    expect(plate(s, 'r1')).toBe(true);
    expect(platesOf(parseSave(JSON.stringify(s)), 'r1')).toBe(2);
    expect(plate(s, 'r1')).toBe(false); // five cards left
    expect([s.cash, coreOf(s).cards.r1, platesOf(s, 'r1')]).toEqual([91_400, 5, 2]);
  });

  it.each([
    ['five stars', { stars: { r1: 5 } }, 'r1'],
    ['a dollar short', { stars: full, cash: 3999, reborn: 0 }, 'r1'],
    ['a card short', { stars: full, cards: { r1: 39 } }, 'r1'],
    ['a crew mate', { stars: full, cards: { m1: 999 } }, 'm1'],
    ['the last one on', { stars: full, plates: { r1: MOST_PLATES }, cash: 1e15 }, 'r1'],
  ] as const)('are not sold: %s', (_, has, id) => {
    const s = make(has);
    expect(canPlate(s, id)).toBe(false);
    const was = JSON.stringify(s);
    expect(plate(s, id)).toBe(false);
    expect(JSON.stringify(s)).toBe(was);
  });

  it('are one percent each of that thing’s own number, with no end to it', () => {
    expect([addOf('r1', 6, 3).defence, addOf('w0', 6, 50).packed]).toEqual([(addOf('r1', 6).defence ?? 0) + 30, 750]);
    for (const id of ITEMS) expect(total([addOf(id, 6, 6), plateAdd(id)])).toEqual(total([addOf(id, 6, 7)]));
    // against rivals of about its own height: far enough from them a blow is as big, or as small, as it gets
    const at = (n: number, foe: number): Build =>
      toBuild(
        total([rules.add?.(make({ stars: full, plates: { r1: n, w0: n }, cur: 1, carry: 'pan' }), 0) as Adds]),
        0,
        foe,
      );
    for (const n of [1, 10, 100]) {
      const [was, is] = [at(n - 1, 1200 + 10 * n), at(n, 1200 + 10 * n)];
      expect(is.taken).toBeLessThan(was.taken);
      expect(dealtBy(is, 'w0')).toBeGreaterThan(dealtBy(was, 'w0'));
      expect(is.top).toBe(was.top);
    }
  });

  it('a save with anything in the plates’ place is a save with none', () => {
    const bad = [undefined, null, 7, 'x', [], { r1: -3 }, { r1: 'x' }, { r1: null }, { r1: 1e300 }, { r1: 2.5e9 }];
    for (const plates of bad) {
      const s = make({ stars: full, plates, cur: 1 });
      expect(platesOf(s, 'r1'), JSON.stringify(plates)).toBe(0);
      expect(plate(s, 'r1')).toBe(true);
      expect(platesOf(s, 'r1')).toBe(1);
    }
    // nor does one that has lost its stars keep them
    expect(platesOf(make({ stars: { r1: 5 }, plates: { r1: 4 } }), 'r1')).toBe(0);
  });
});
