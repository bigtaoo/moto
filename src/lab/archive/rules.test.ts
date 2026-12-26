// G04: the archive over a save: settling a race, back pay, what is lent, and broken records.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { buyCarry, carryPrice } from '../../shop';
import { WEAPON, type WeaponKind } from '../../sim/config';
import type { World } from '../../sim/world';
import { LEVEL_HATS, owns } from '../../wardrobe';
import { LEVEL_PAINTS } from '../../wardrobeMore';
import type { Finish } from '../core/dept';
import { coreOf } from '../core/state';
import { room } from '../mods/stars';

const sent = vi.hoisted(() => [] as { name: string; data: Record<string, unknown> }[]);
vi.mock('../../funnel', () => ({
  event: (name: string, data: Record<string, unknown>) => sent.push({ name, data }),
}));

const { rules, claim, ON_CARD } = await import('./rules');
const { contractSlots, gearSlots, levelOf, standOf, trainPoints } = await import('./levels');
const { lend, waiting } = await import('./pay');
const { giftAt, totalTo } = await import('./road');
type Note = import('./rules').Note;

const saved = (more: object = {}): Save => parseSave(JSON.stringify({ v: 7, races: 30, played: 30, ...more }));
const at = (lv: number, more: object = {}, mine: object = {}): Save =>
  saved({ lab: { core: { played: 0 }, archive: { xp: totalTo(lv), got: lv, ...mine } }, ...more });
const race = (more: Partial<Finish> & { kos?: number } = {}): Finish => ({
  kind: 'cup',
  share: 1,
  w: { kos: more.kos ?? 0 } as World,
  place: 1,
  falls: 0,
  paid: 0,
  extra: 0,
  data: 0,
  now: 1,
  ...more,
});
const run = (s: Save, f = race()): Note => rules.settle?.(s, f) as Note;
const ups = () => sent.filter((e) => e.name === 'lv_up').map((e) => e.data);
const cardSum = (s: Save): number => Object.values(coreOf(s).cards).reduce<number>((a, n) => a + (n ?? 0), 0);

beforeEach(() => {
  sent.length = 0;
});

describe('a race', () => {
  it('adds its xp, and says where the bar was and is', () => {
    const s = at(20);
    const n = run(s, race({ kos: 2, falls: 1 }));
    expect(n).toMatchObject({ xp: 123, was: 0, up: 0, loot: null, held: 0, now: { lv: 20, have: 123, cost: 720 } });
    expect(run(s).was).toBeCloseTo(123 / 720);
    expect(ups()).toEqual([]);
  });

  it('is worth half in a side mode, and the launch has no place and no world', () => {
    expect(run(at(20), race({ kind: 'free', share: 0.5, kos: 2 })).xp).toBe(60);
    // a rally stage is 0.6 of a race long and still a side mode: half of its length
    const stage = run(at(20), race({ kind: 'rally', share: 0.6, kos: 2 })).xp;
    expect(stage).toBe(run(at(20), race({ kind: 'free', share: 0.3, kos: 2 })).xp);
    expect(run(at(20), race({ kind: 'launch', share: 0.1, w: null, place: 0 })).xp).toBe(5);
    // the newcomer's floor is for the cup only
    expect(run(at(12, { races: 6 }), race({ kind: 'free', share: 0.5 })).xp).toBe(55);
    expect(run(at(12, { races: 6 })).xp).toBe(200);
  });

  it('pays a new level at once and reports it once', () => {
    const s = at(10, { cash: 100 });
    part(s).xp = totalTo(11) - 5;
    const n = run(s);
    expect(n).toMatchObject({ up: 1, was: 0, held: 0, now: { lv: 11 }, loot: { cash: 900, marks: [] } });
    expect(s.cash).toBe(1000);
    expect(ups()).toEqual([{ lv: 11, n: 1, held: 0, races: 30 }]);
    run(s);
    expect(s.cash).toBe(1000);
  });

  const part = (s: Save) => s.lab.archive as Record<string, unknown>;
});

describe('an old career', () => {
  it('gets half a race of xp for each one run before the lab, in one parcel it takes by hand', () => {
    const s = saved({ races: 300, played: 300, lab: { core: { played: 300 }, archive: {} } });
    rules.first?.(s, 300);
    expect(levelOf(s)).toBeGreaterThan(ON_CARD);
    const lv = levelOf(s);
    const n = run(s);
    expect(n).toMatchObject({ up: 0, loot: null });
    expect(n.held).toBe(levelOf(s) - 1);
    expect([rules.dot?.(s, 1), cardSum(s)]).toEqual([1, 0]);
    const loot = claim(s);
    expect(loot?.cash).toBeGreaterThan(0);
    expect(Object.keys(loot?.boxes ?? {})).toEqual(expect.arrayContaining(['iron', 'safe']));
    expect([waiting(s), rules.dot?.(s, 1), claim(s)]).toEqual([0, 0, null]);
    expect(ups()).toEqual([{ lv: levelOf(s), n: levelOf(s) - 1, held: 1, races: 300 }]);
    expect(levelOf(s)).toBeGreaterThanOrEqual(lv);
  });

  it('gives a new one what its first races earned, and nothing twice after the store', () => {
    const s = saved({ races: 4, played: 4, lab: { core: { played: 0 }, archive: {} } });
    rules.first?.(s, 0);
    expect(run(s).up).toBeGreaterThan(0);
    const again = parseSave(JSON.stringify(s));
    expect([levelOf(again), waiting(again)]).toEqual([levelOf(s), 0]);
  });
});

describe('a look put on a level that is paid already (§3.3.212)', () => {
  it('comes with the next race, without a word and once', () => {
    const s = at(60, { paint: { cur: 21, owned: [0, 21] } });
    expect(run(s, race({ place: 8 })).loot).toBeNull();
    const till60 = [];
    for (let lv = 2; lv <= 60; lv++) till60.push(giftAt(lv, 0).look);
    const paints = till60.flatMap((l) => (l?.k === 'paint' ? [l.i] : []));
    expect(paints.length).toBeGreaterThan(30);
    for (const i of paints) expect(owns(s, { k: 'paint', i }), `${i}`).toBe(true);
    expect(s.paint.cur).toBe(21);
    const had = s.paint.owned.length;
    run(s, race({ place: 8 }));
    expect(s.paint.owned).toHaveLength(had);
  });
});

describe('the first ten levels', () => {
  const climb = (more: object = {}): Save => {
    const s = at(1, { races: 4, played: 4, ...more });
    (s.lab.archive as Record<string, unknown>).xp = totalTo(10);
    claim(s);
    return s;
  };

  it('hand over the hat, the paint, the cart for a ride and the teammate for three', () => {
    const s = climb();
    expect([owns(s, { k: 'hat', i: LEVEL_HATS[0] }), s.hat.cur]).toEqual([true, LEVEL_HATS[0]]);
    expect([owns(s, { k: 'paint', i: LEVEL_PAINTS[0] }), s.paint.cur]).toEqual([true, 0]);
    expect([s.mon.trial, s.garage.owned]).toEqual([1, [0]]);
    expect([s.pit.mate, (s.lab.archive as { mate: number }).mate]).toEqual([true, 2]);
    expect(cardSum(s)).toBe(9);
    // the next one rides along after the race, and no more than three in all
    for (const left of [1, 0, 0]) {
      s.pit.mate = undefined;
      run(s, race({ kind: 'free', share: 0.5, place: 8 }));
      expect((s.lab.archive as { mate: number }).mate).toBe(left);
    }
    expect(s.pit.mate).toBeUndefined();
  });

  it('leave a hat that is worn alone, and give cards for a cart that is there', () => {
    const s = climb({ hat: { cur: 1, owned: [0, 1] }, garage: { cur: 1, owned: [0, 1] } });
    expect([s.hat.cur, s.mon.trial]).toEqual([1, parseSave(null).mon.trial]);
    expect(cardSum(s)).toBe(11);
    expect(coreOf(s).cards.r1).toBeGreaterThanOrEqual(9);
  });

  it('keep the cart waiting while another ride is lent, and turn it into cards if it is bought', () => {
    const s = at(4, { mon: { trial: 3 } });
    (s.lab.archive as Record<string, unknown>).xp = totalTo(5);
    claim(s);
    expect([s.mon.trial, (s.lab.archive as { cart: number }).cart]).toEqual([3, 1]);
    s.garage.owned.push(1);
    run(s);
    expect([(s.lab.archive as { cart?: number }).cart, coreOf(s).cards.r1]).toEqual([undefined, 2]);
    // the cart has every star by then: its cards are kept all the same (§3.3.206)
    const t = at(16, { garage: { cur: 0, owned: [0, 1] } });
    Object.assign(t.lab, { mods: { stars: { r1: 6 } }, archive: { ...(t.lab.archive as object), cart: 1 } });
    lend(t);
    expect(coreOf(t).cards.r1).toBe(2);
  });
});

describe('weapons for free', () => {
  const free = { free: { chicken: 2, cone: 1 } };

  it('cost nothing in the garage while they last, and are not owned', () => {
    const s = at(10, { cash: 5000 }, free);
    const full = carryPrice(at(10), 'chicken');
    expect(full).toBeGreaterThan(0);
    for (const left of [1, 0]) {
      expect(carryPrice(s, 'chicken')).toBe(0);
      expect(buyCarry(s, 'chicken')).toBe(true);
      expect((s.lab.archive as typeof free).free.chicken).toBe(left);
      s.carry = null;
    }
    expect([s.cash, carryPrice(s, 'chicken')]).toEqual([5000, full]);
  });

  it('are packed by themselves until there is a tab to pick them in', () => {
    const s = at(6, { races: 6 }, free);
    const got: (WeaponKind | null)[] = [];
    for (let i = 0; i < 4; i++) {
      s.carry = null;
      run(s, race({ kind: 'free', share: 0.5, place: 8 }));
      got.push(s.carry);
    }
    expect(got).toEqual(['chicken', 'chicken', 'cone', null]);
    const later = at(6, {}, free);
    run(later);
    expect(later.carry).toBeNull();
  });
});

describe('cards', () => {
  it('go to what still has a star to get, and wait for a plate on the ride when nothing has (§3.3.206)', () => {
    const full: Record<string, number> = {};
    const s0 = at(11);
    for (const id of ['r0', ...Object.keys(WEAPON).map((_, i) => `w${i}`)]) full[id] = room(s0, id as `r${number}`);
    const s = at(11, { cash: 0, lab: { core: { played: 0, cards: full }, archive: { xp: totalTo(12), got: 11 } } });
    const loot = claim(s);
    expect([loot?.cards, loot?.cash, s.cash]).toEqual([{ r0: 4 }, 0, 0]);
    expect(coreOf(s).cards.r0).toBe(full.r0 + 4);
    const t = at(15);
    (t.lab.archive as Record<string, unknown>).xp = totalTo(16);
    expect(Object.keys(claim(t)?.cards ?? {})[0]).toMatch(/^w/);
  });
});

describe('what the level opens elsewhere', () => {
  it('a contract at 30, gear slots at 40, a training point a level from 10', () => {
    expect([29, 30].map((n) => contractSlots(at(n)))).toEqual([3, 4]);
    expect([39, 40].map((n) => gearSlots(at(n)))).toEqual([0, 10]);
    expect([1, 9, 10, 25].map((n) => trainPoints(at(n)))).toEqual([0, 0, 1, 16]);
  });

  it('reads without making a record', () => {
    const s = saved();
    expect([levelOf(s), contractSlots(s), gearSlots(s), trainPoints(s)]).toEqual([1, 3, 0, 0]);
    expect(s.lab.archive).toBeUndefined();
  });
});

describe('a broken record', () => {
  it('runs, and pays nothing it cannot be sure of', () => {
    for (const mine of [
      { xp: 'lots', got: 4 },
      { xp: -5, got: 3 },
      { xp: totalTo(9), got: 'x' },
      { xp: totalTo(9), got: 99, free: 'none', mate: 'x', cart: null },
      {},
    ]) {
      const s = saved({ cash: 7, lab: { core: { played: 0 }, archive: mine } });
      expect(waiting(s), JSON.stringify(mine)).toBe(0);
      expect(run(s).now.lv).toBeGreaterThanOrEqual(1);
      expect(s.cash).toBe(7);
    }
    const s = saved({ lab: { core: { played: 0 }, archive: { xp: 'lots', got: 4 } } });
    expect(standOf(s)).toMatchObject({ lv: 4, have: 0 });
  });
});
