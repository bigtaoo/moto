// G17: where the classes' weapons can be had -- the shop, cards from a crate, a contract or a level -- and how
// their stars get from the bay into a race's block.
import { describe, expect, it, vi } from 'vitest';
import type { Save } from '../../meta';
import type { Rules, Shell } from '../core/dept';

vi.mock('../../funnel', () => ({ event: () => {} }));

const { armsShown } = await import('../../garageRules');
const { parseSave } = await import('../../meta');
const { armOpen, buyCarry, carryPrice } = await import('../../shop');
const { PLAIN } = await import('../../sim/build');
const { WEAPON } = await import('../../sim/config');
const { World } = await import('../../sim/world');
const { pool } = await import('../box/draw');
const { blockOf, toBuild, total } = await import('../core/build');
const { powerOf } = await import('../core/power');
const { Lab } = await import('../core/run');
const { part } = await import('../core/state');
const { payAll } = await import('../archive/pay');
const { pay } = await import('../sponsor/pay');
const { ARM_STARS, fxOf } = await import('./arms');

type Kind = keyof typeof WEAPON;
const KINDS = Object.keys(WEAPON) as Kind[];
const old = (more: object = {}): Save =>
  parseSave(JSON.stringify({ v: 7, races: 60, tier: 1, cash: 100_000, ...more }));

describe('who can have which', () => {
  it('sells a class’s weapon from that class on, and tells of it from the class before', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((reborn) => armsShown(old({ reborn })))).toEqual([7, 9, 10, 11, 12, 12, 12]);
    // a first career's last season hears of class C
    expect(armsShown(old({ tier: 2 }))).toBe(8);
    for (let reborn = 0; reborn < 7; reborn++) {
      const open = KINDS.filter((k) => armOpen(old({ reborn }), k));
      expect(open).toHaveLength(Math.min(12, 7 + reborn));
    }
  });

  it('won’t sell what the class has not opened', () => {
    const s = old();
    expect(buyCarry(s, 'plunger')).toBe(false);
    expect([s.carry, s.cash]).toEqual([null, 100_000]);
    const c = old({ reborn: 1 });
    expect(buyCarry(c, 'plunger')).toBe(true);
    expect([c.carry, c.cash]).toEqual(['plunger', 100_000 - carryPrice(old({ reborn: 1 }), 'plunger')]);
  });

  it('keeps the cards of classes to come out of crates, contracts and levels', () => {
    const latest = (ids: string[]): number => Math.max(...ids.filter((i) => i[0] === 'w').map((i) => +i.slice(1)));
    for (const [reborn, last] of [
      [0, 6],
      [1, 8],
      [5, 11],
    ]) {
      const s = old({ reborn });
      expect(latest(pool(s))).toBe(last);
      const got: string[] = [];
      for (let n = 0; n < 40; n++)
        got.push(...pay(s, { x: 'cards', z: 0 } as unknown as Parameters<typeof pay>[1], n).cards.map(([id]) => id));
      expect(latest(got)).toBe(last);
    }
    const s = old();
    Object.assign(part(s, 'archive'), { xp: 1e6, got: 1 });
    expect(latest(Object.keys(payAll(s)?.cards ?? {}))).toBeLessThanOrEqual(6);
  });
});

describe('what the third and fifth stars add', () => {
  it('is one thing each, for all twelve', () => {
    for (const k of KINDS) {
      for (const fx of ARM_STARS[k]) expect(Object.keys(fx), k).toHaveLength(1);
      expect(fxOf(k, 2)).toEqual({});
      expect(fxOf(k, 4)).toEqual(ARM_STARS[k][0]);
      expect(fxOf(k, 6)).toEqual({ ...ARM_STARS[k][0], ...ARM_STARS[k][1] });
    }
  });
});

describe('the way into a race', () => {
  const pan = { arms: { pan: { attack: 250, fx: { stun: 15 } } } };

  it('is the block’s `arms`: that weapon hits harder than the player does', () => {
    const b = toBuild(total([{ attack: 400 }, pan]), 0, 1000);
    expect(b.dealt).toBe(toBuild(total([{ attack: 400 }]), 0, 1000).dealt);
    expect(b.arms?.pan?.dealt).toBe(toBuild(total([{ attack: 650 }]), 0, 1000).dealt);
    expect(b.arms?.pan?.fx).toEqual({ stun: 15 });
    expect(Object.keys(b.arms ?? {})).toEqual(['pan']);
    expect('arms' in toBuild(total([{ attack: 400 }]), 0, 1000)).toBe(false);
  });

  it('counts the packed weapon as attack in the power, and only there', () => {
    expect(powerOf(total([{ packed: 250 }]), 0)).toBe(powerOf(total([{ attack: 250 }]), 0));
    expect(toBuild(total([{ packed: 250 }]), 0, 1000)).toEqual(PLAIN);
  });

  it('puts the class’s weapons on the road once the licence hall is there', async () => {
    const shell = (id: Shell['id'], rules: Rules): Shell => ({
      id,
      ready: true,
      rules: () => Promise.resolve({ rules }),
    });
    const game = async (...shells: Shell[]) => {
      const l = new Lab(shells);
      await l.preload();
      return l;
    };
    const s = old({ reborn: 5, lab: { core: { played: 0 }, licence: { earned: 5 } } });
    const mods = shell('mods', { add: () => pan });
    const hall = await game(mods, shell('licence', {}));
    const block = blockOf(hall, s, 1, 0);
    expect(block).toMatchObject({ cls: 5, arms: 5 });
    expect(block?.build?.arms?.pan?.fx).toEqual({ stun: 15 });
    // no hall yet: class D's road
    expect(blockOf(await game(mods), s, 1, 0)).not.toHaveProperty('arms');
  });

  it('is told the race: what is ridden, and whether anything may be carried', async () => {
    const seen: unknown[] = [];
    const mods: Shell = {
      id: 'mods',
      ready: true,
      rules: () => Promise.resolve({ rules: { add: (_s, _n, race) => (seen.push(race), {}) } }),
    };
    const l = new Lab([mods]);
    await l.preload();
    blockOf(l, old(), 1, 0, { chase: true, ride: 3 });
    blockOf(l, old(), 1, 0);
    expect(seen).toEqual([{ chase: true, ride: 3 }, undefined]);
  });

  it('reaches the hand: a five-star pan off the road has its stars, the bat before it has none', () => {
    const w = new World({ seed: 1, weapon: 'bat', build: toBuild(total([pan]), 0, 1000) });
    expect(w.build?.arms?.[w.player.weapon as Kind]).toBeUndefined();
    w.player.weapon = 'pan';
    expect(w.build?.arms?.pan?.dealt).toBeGreaterThan(1000);
  });
});
