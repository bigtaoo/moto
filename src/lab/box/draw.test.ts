// G05: what a crate holds. The mod bay is another card's: here a stand-in for it is open or shut (`Env.cards`,
// and through the real lab in ./rules.test.ts).
import { describe, expect, it } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { type CardId, coreOf, part } from '../core/state';
import { MOST_STARS, room, STAR_CARDS } from '../mods/stars';
import { bayOf, type Thing, WEAPONS } from './bay';
import { write } from '../crew/record';
import type { Lab } from '../core/run';
import { draw, type Env, mates, pool, rideCard, worth } from './draw';
import { bench, take } from './rules';
import { unpack } from '../gear/piece';
import { CARDS, CASH, DATA, GEAR, MINE, PITY, SPARE } from './table';

const OPEN: Env = { cards: true, extra: 0 };
const SHUT: Env = { cards: false, extra: 0 };

/** A career with a bay of its own, `boxes` cardboard crates in it. */
const at = (seed: number, boxes = 1): Save => {
  const s = parseSave(null);
  bayOf(s).seed = seed;
  bayOf(s).have.paper = boxes;
  return s;
};
const stars = (s: Save, of: Partial<Record<CardId, number>>): void => {
  part(s, 'mods').stars = of;
};
const hold = (s: Save, cards: Partial<Record<CardId, number>>): void => {
  Object.assign(coreOf(s).cards, cards);
};
const fill = (s: Save, ids: readonly CardId[]): void => stars(s, Object.fromEntries(ids.map((id) => [id, MOST_STARS])));
const cards = (things: readonly Thing[]): CardId | undefined => things.find((t) => t.is === 'cards')?.id;
/** Whose cards the next `n` cardboard crates have; the first thing is taken from each. */
const run = (s: Save, n: number, env = OPEN): (CardId | undefined)[] =>
  Array.from({ length: n }, () => {
    const id = cards(bench(s, env)?.out.things ?? []);
    take(s, 1);
    return id;
  });

describe('the three things', () => {
  it('are cards, cash and data, more of each in a better crate', () => {
    const s = at(1);
    for (const kind of ['paper', 'iron', 'safe'] as const) {
      const size = CARDS[kind] / CARDS.paper;
      const things = draw(s, bayOf(s), kind, { cards: true, extra: 2 });
      expect(things.map((t) => t.is)).toEqual(['cards', 'cash', 'data']);
      expect([things[0].n, things[1].cash, things[2].data]).toEqual([
        CARDS[kind] + 2,
        Math.round(CASH * size),
        DATA * size,
      ]);
    }
  });

  it('have no cards while the mod bay is shut, and are still three different ones', () => {
    const s = at(1);
    expect(draw(s, bayOf(s), 'paper', SHUT)).toEqual([
      { is: 'cash', cash: 900, data: 0 },
      { is: 'data', cash: 0, data: 32 },
      { is: 'mix', cash: 450, data: 16 },
    ]);
  });

  it('are cards for plates (G22) when every ride and weapon has all its stars: the ride in use, or the weapon', () => {
    const got = new Set<CardId | undefined>();
    for (let seed = 0; seed < 60; seed++) {
      const s = at(seed);
      fill(s, pool(s));
      bayOf(s).arm = 'cone';
      const things = draw(s, bayOf(s), 'paper', { cards: true, extra: 1 });
      expect(things.map((t) => t.is)).toEqual(['cards', 'cash', 'data']);
      expect(things[0].n).toBe(CARDS.paper + 1);
      got.add(things[0].id);
    }
    expect(got).toEqual(new Set([rideCard(at(1)), `w${WEAPONS.indexOf('cone')}`]));
  });

  it('are never cards for a plate while anything has a star to go to', () => {
    for (let seed = 0; seed < 200; seed++) {
      const s = at(seed);
      fill(
        s,
        pool(s).filter((id) => id !== 'w4'),
      );
      part(s, 'mods').plates = { r0: 3 };
      expect(cards(draw(s, bayOf(s), 'paper', OPEN))).toBe('w4');
    }
  });

  it('are the same for the same seed and number, and others for another', () => {
    const one = run(at(77, 40), 40);
    expect(run(at(77, 40), 40)).toEqual(one);
    expect(run(at(78, 40), 40)).not.toEqual(one);
  });
});

describe('whose cards', () => {
  it('are never those of a ride further off than the next one', () => {
    const s = at(5, 400);
    expect(pool(s)).toEqual(['r0', 'r1', 'w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6']);
    expect(new Set(run(s, 400))).toEqual(new Set(pool(s)));
    s.garage.owned = [0, 1, 3];
    expect(pool(s).filter((id) => id[0] === 'r')).toEqual(['r0', 'r1', 'r2', 'r3']);
    s.garage.owned = [0, 1, 2, 3, 4, 5];
    expect(pool(s).filter((id) => id[0] === 'r')).toHaveLength(6);
    // G17: class C's first ride is the next one from the season before it
    s.reborn = 1;
    expect(pool(s)).toContain('r6');
    expect(pool(s)).not.toContain('r7');
    s.garage.owned.push(6);
    expect(pool(s)).toContain('r7');
  });

  it('are never those of one that has all it can use', () => {
    const s = at(6, 300);
    fill(s, ['r0', 'w1', 'w2']);
    hold(s, { w3: STAR_CARDS.reduce((a, b) => a + b) }); // no star bought yet, but the cards are in hand
    const got = new Set(run(s, 300));
    for (const id of ['r0', 'w1', 'w2', 'w3'] as const) expect(got.has(id), id).toBe(false);
    expect(got.has('r1')).toBe(true);
  });

  it('have the ride in use in one of any ten cardboard crates', () => {
    for (let seed = 0; seed < 40; seed++) {
      const s = at(seed, 60);
      s.garage.owned = [0, 1, 2, 3, 4, 5];
      s.garage.cur = 2;
      const got = run(s, 60);
      for (let i = 0; i + PITY <= got.length; i++) expect(got.slice(i, i + PITY), `${seed}:${i}`).toContain('r2');
    }
  });

  it('owe that crate until the ride in use can take cards again', () => {
    const s = at(9, 40);
    fill(s, ['r0']);
    expect(run(s, 20)).not.toContain('r0');
    expect(bayOf(s).dry).toBe(20);
    stars(s, {});
    expect(run(s, 1)).toEqual(['r0']);
    expect(bayOf(s).dry).toBe(0);
  });

  it('do not count a crate without cards towards it', () => {
    const s = at(9, 12);
    run(s, 12, SHUT);
    expect([bayOf(s).dry, bayOf(s).no]).toEqual([0, 12]);
  });

  it('are for the ride in use or the weapon in hand more often than chance alone', () => {
    let [ride, arm, n] = [0, 0, 0];
    for (let seed = 0; seed < 4000; seed++) {
      const s = at(seed);
      s.garage.owned = [0, 1, 2, 3, 4, 5];
      Object.assign(bayOf(s), { arm: 'cone', no: 1 }); // the first crate ever is the ride's (§3.3.273)
      const id = cards(draw(s, bayOf(s), 'paper', OPEN));
      n++;
      if (id === rideCard(s)) ride++;
      if (id === `w${WEAPONS.indexOf('cone')}`) arm++;
    }
    const want = MINE / 2 + (1 - MINE) / 13;
    for (const got of [ride, arm]) expect(Math.abs(got / n - want)).toBeLessThan(0.02);
  });
});

describe('the crew in a crate (R11)', () => {
  const only = (...depts: string[]): Lab => ({ open: (_: Save, d: string) => depts.includes(d) }) as unknown as Lab;

  it('is whoever has signed, once the crew is open', () => {
    const s = at(4);
    expect(mates(s, 0, only('crew'))).toEqual([]);
    write(s, { signed: [7, 2], mate: true });
    expect(mates(s, 0, only('crew'))).toEqual(['m0', 'm2', 'm7']);
    expect(mates(s, 0, only('mods'))).toEqual([]);
  });

  it('gets cards like a ride or a weapon, until it has all it can use', () => {
    const crew: CardId[] = ['m0', 'm2'];
    const s = at(4, 400);
    stars(s, { m0: MOST_STARS });
    const got = run(s, 400, { ...OPEN, crew });
    expect(got).toContain('m2');
    expect(got).not.toContain('m0');
    // nobody in: the very crates there were before
    expect(run(at(4, 60), 60, { ...OPEN, crew: [] })).toEqual(run(at(4, 60), 60));
  });

  it('is the same after a reload, and a card for nobody is drawn again', () => {
    const env: Env = { ...OPEN, crew: ['m2'] };
    const s = at(1);
    fill(s, pool(s)); // only the crew is left to want any
    const things = bench(s, env)?.out.things ?? [];
    expect(things[0].id).toBe('m2');
    expect(bayOf(parseSave(JSON.stringify(s))).out?.things).toEqual(things);
    for (const id of ['m8', 'm02', 'w12', 'r12', 'x1', 2]) {
      const raw = JSON.parse(JSON.stringify(s));
      raw.lab.box.out.things[0].id = id;
      expect(bayOf(parseSave(JSON.stringify(raw))).out, String(id)).toBeNull();
    }
  });
});

describe('taking cards', () => {
  const all = STAR_CARDS.reduce((a, b) => a + b);

  it('turns a crew mate’s past the last star into money, at the moment they are taken', () => {
    const s = at(1);
    hold(s, { m0: all - 2 });
    expect(room(s, 'm0')).toBe(2);
    const t: Thing = { is: 'cards', cash: 0, data: 0, id: 'm0', n: 6 };
    expect(worth(s, t)).toEqual({ cash: SPARE * 4, data: 0, cards: { m0: 2 } });
    hold(s, { m0: all });
    expect(worth(s, t)).toEqual({ cash: SPARE * 6, data: 0, cards: {} });
  });

  it('keeps every card of a ride or a weapon: past the stars they are for plates (G22)', () => {
    const s = at(1);
    hold(s, { w0: all - 2, r0: 5000 });
    for (const id of ['w0', 'r0'] as const)
      expect(worth(s, { is: 'cards', cash: 0, data: 0, id, n: 6 })).toEqual({ cash: 0, data: 0, cards: { [id]: 6 } });
  });
});

describe('gear in a crate (G12)', () => {
  const WITH: Env = { ...OPEN, gear: true };

  it('is in the iron ones and the safes once the gear store is open, in the place of the cash or the data', () => {
    const gone = new Set<string>();
    for (let seed = 1; seed < 40; seed++)
      for (const kind of ['paper', 'iron', 'safe'] as const) {
        const s = at(seed);
        const without = draw(s, bayOf(s), kind, OPEN);
        const things = draw(s, bayOf(s), kind, WITH);
        const i = things.findIndex((t) => t.is === 'gear');
        if (kind === 'paper') {
          expect(things).toEqual(without);
          continue;
        }
        expect(i).toBeGreaterThan(0);
        expect(things[i].n).toBe(GEAR[kind]);
        expect(unpack(things[i].g)).not.toBeNull();
        gone.add(without[i].is);
        // what else there is stays what it was
        expect(things.filter((_, k) => k !== i)).toEqual(without.filter((_, k) => k !== i));
        expect(things).toEqual(draw(s, bayOf(s), kind, WITH));
      }
    expect([...gone].sort()).toEqual(['cash', 'data']);
  });

  it('goes into the backpack, all of it, and nothing else with it', () => {
    const s = at(5, 0);
    bayOf(s).have.safe = 1;
    const i = bench(s, WITH)?.out.things.findIndex((t) => t.is === 'gear') ?? -1;
    const packed = bayOf(s).out?.things[i].g;
    const [cash, { data }] = [s.cash, coreOf(s)];
    expect(take(s, i)).toEqual([{ gear: [packed, packed, packed] }]);
    expect(coreOf(s).gear).toEqual([packed, packed, packed]);
    expect([s.cash, coreOf(s).data]).toEqual([cash, data]);
  });

  it('is the same piece after a reload, and a crate with a broken one is drawn again', () => {
    const s = at(6, 0);
    bayOf(s).have.iron = 1;
    const things = bench(s, WITH)?.out.things ?? [];
    expect(bayOf(parseSave(JSON.stringify(s))).out?.things).toEqual(things);
    for (const bad of [{ g: -1 }, { g: 'x' }, { n: 9 }, { n: 0 }]) {
      const raw = JSON.parse(JSON.stringify(s));
      Object.assign(
        raw.lab.box.out.things.find((t: Thing) => t.is === 'gear'),
        bad,
      );
      expect(bench(parseSave(JSON.stringify(raw)), WITH)?.out.things, JSON.stringify(bad)).toEqual(things);
    }
  });
});
