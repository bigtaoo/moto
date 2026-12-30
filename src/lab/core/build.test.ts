// G03: what the lab gives a career race and when it gives nothing, power, and the gap after a race with the
// three upgrades that close it soonest.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import type { RaceKind, Rules, Shell, Step } from './dept';

vi.mock('../../funnel', () => ({ event: () => {} }));

const { capped, PLAIN } = await import('../../sim/build');
const { CLASSES } = await import('../../sim/classes');
const { LAB_FROM, labHook, raceOpts } = await import('../../raceOpts');
const { OLD_FROM } = await import('../../opens');
const { blockOf, EASING, felt, foeNow, foeOf, raceClass, SETTLING, steep, toBuild, total } = await import('./build');
const { asked, power, powerOf, recommended } = await import('./power');
const { gapOf, shortOf } = await import('./gap');
const { block, lab: game, Lab } = await import('./run');

const old = (races = 40, more: object = {}): Save => parseSave(JSON.stringify({ v: 7, races, tier: 1, ...more }));
const make = (id: Shell['id'], rules: Rules): Shell => ({ id, rules: () => Promise.resolve({ rules }) });
const labOf = async (...shells: Shell[]) => {
  const l = new Lab(shells);
  await l.preload();
  return l;
};
const step = (key: string, cash: number, attack = 100, more: Partial<Step> = {}): Step => ({
  key,
  name: () => key,
  cost: { cash },
  add: { attack },
  open: true,
  ...more,
});

describe('the sum of the departments', () => {
  it('adds, and takes the last second perk named', () => {
    const t = total([{ attack: 50, perk2: 'bomb' as never }, { attack: 30, top: 200, defence: Number.NaN }, {}]);
    expect([t.attack, t.top, t.defence, t.perk2]).toEqual([80, 200, 0, 'bomb']);
  });

  it('is nothing at all when nobody adds anything', () => {
    expect(toBuild(total([]), 0, 1000)).toEqual(PLAIN);
  });

  it('is felt as the fifth power of what the rivals have, within reason', () => {
    expect([steep(1), steep(0.8).toFixed(2), steep(1.2).toFixed(2), steep(0), steep(9)]).toEqual([
      1,
      '0.33',
      '2.49',
      0.15,
      12,
    ]);
    expect(felt(1800, 1800)).toBe(1800);
  });

  it('is capped as the sim caps it', () => {
    const b = toBuild(total([{ top: 99_000, accel: 9000, steer: 9000, push: 9000 }]), 0, 1000);
    expect(b).toEqual(capped(b, 0));
    expect(b.accel).toBeLessThan(10_000);
  });
});

describe('what a race is given', () => {
  const box = make('box', { add: () => ({ attack: 200, defence: 200 }) });

  it('is nothing before race four, with no department, or with one whose rules did not come', async () => {
    const l = await labOf(box);
    expect(blockOf(l, old(LAB_FROM - 1), 0, 1)).toBeNull();
    expect(blockOf(l, old(LAB_FROM), 0, 1)?.build?.dealt).toBe(felt(1200, 1000));
    expect(blockOf(await labOf(), old(), 0, 1)).toBeNull();
    expect(blockOf(new Lab([box]), old(), 0, 1)).toBeNull();
  });

  it('carries a class once there is something to meet the harder rivals with', async () => {
    expect(blockOf(await labOf(box), old(), 2, 1)).not.toHaveProperty('cls');
    const b = blockOf(await labOf(box, make('research', {})), old(), 2, 1);
    expect(b).toMatchObject({ cls: 0, build: { dealt: felt(1200, CLASSES[0].foe[2]) } });
    expect(
      blockOf(await labOf(make('licence', {})), old(40, { reborn: 2, lab: { licence: { earned: 2 } } }), 1, 1)?.cls,
    ).toBe(2);
  });

  it('is nothing while the rules of the departments that are built are not in yet', () => {
    expect([game.whole, block(old(), 1), asked(game, old())]).toEqual([false, null, null]);
  });

  it('goes to the career’s races and not to the free ones', () => {
    const s = old();
    const was = raceOpts(s, { seed: 1 } as never);
    labHook.block = () => ({ build: { ...PLAIN, dealt: 1500 }, cls: 1 });
    try {
      expect(raceOpts(s, { seed: 1 } as never)).toEqual({ ...was, build: { ...PLAIN, dealt: 1500 }, cls: 1 });
    } finally {
      labHook.block = undefined;
    }
    expect(raceOpts(s, { seed: 1 } as never)).toEqual(was);
  });
});

describe('a career older than the lab', () => {
  it('meets the old rivals for its first races, with what it has bought by then', async () => {
    const l = await labOf(make('research', { add: () => ({ attack: 100, defence: 0 }) }));
    const at = (races: number) => old(races, { tier: 2, lab: { core: { played: 45 } } });
    const first = blockOf(l, at(45), 2, 1);
    expect(first).not.toHaveProperty('cls');
    expect(first?.build?.dealt).toBe(felt(1100, 1000));
    expect(asked(l, at(45 + SETTLING - 1))).toBeNull();
    expect(blockOf(l, at(45 + SETTLING), 2, 1)?.cls).toBe(0);
    expect(asked(l, at(45 + SETTLING + EASING))).toBe(recommended(0, 2));
  });

  it('meets the new ones a little at a time after them, and is asked for as little', async () => {
    const l = await labOf(make('research', { add: () => ({ attack: 100, defence: 100 }) }));
    const at = (n: number) => old(45 + n, { tier: 2, lab: { core: { played: 45 } } });
    const foe = (n: number) => foeNow(at(n), raceClass(l, at(n)), 2);
    const dealt = (n: number) => {
      const s = at(n);
      return (blockOf(l, s, 2, 1)?.build?.dealt ?? 0) / foeOf(raceClass(l, s), 2);
    };
    for (let n = 1; n < SETTLING + EASING + 5; n++) {
      const up = foe(n) / foe(n - 1);
      expect(up, `race ${n}`).toBeGreaterThanOrEqual(1);
      expect(up, `race ${n}`).toBeLessThan(1.03);
      // what the player feels, and what the page asks for, are those rivals and not the table's
      expect(dealt(n), `race ${n}`).toBeCloseTo(steep(1100 / foe(n)), 2);
      if (n >= SETTLING) expect(Math.abs((asked(l, at(n)) ?? 0) - 0.95 * foe(n)), `race ${n}`).toBeLessThan(2);
    }
    expect([foe(SETTLING - 1), foe(SETTLING + EASING)]).toEqual([1000, foeOf(0, 2)]);
  });

  it('is measured by its weapons as by the rest of it, by those rivals', async () => {
    const l = await labOf(
      make('research', { add: () => ({ attack: 1500, arms: { bat: { attack: 500, fx: {} } } }) }),
      make('licence', {}),
    );
    const s = old(200, { tier: 1, reborn: 1, lab: { licence: { earned: 1 } } });
    const b = blockOf(l, s, 1, 1)?.build;
    const foe = foeNow(s, 1, 1);
    expect((b?.arms?.bat?.dealt ?? 0) / foeOf(1, 1)).toBeCloseTo(steep(3000 / foe), 2);
  });

  it('is asked for no more than the table when it is a new career', async () => {
    const l = await labOf(make('research', {}));
    const s = old(OLD_FROM + SETTLING, { tier: 2 });
    expect([foeNow(s, raceClass(l, s), 2), asked(l, s)]).toEqual([foeOf(0, 2), recommended(0, 2)]);
  });

  it('rebuilt before the licences, is asked for its class by a department that adds by it, and keeps what that adds', async () => {
    const failed: unknown[] = [];
    const l: InstanceType<typeof Lab> = new Lab(
      [
        make('licence', {}),
        make('crew', { add: (s) => ({ attack: 500, defence: 500, wingAttack: foeOf(raceClass(l, s as Save), 1) }) }),
      ],
      (e) => failed.push(e),
    );
    await l.preload();
    const s = old(80, { reborn: 2 });
    expect(l.adds(s, 1)).toMatchObject([{ id: 'crew', add: { attack: 500 } }]);
    // up to class D's rivals and no higher: measured by all that it has
    expect([raceClass(l, s), failed]).toEqual([0, []]);
  });

  it('is not a new one, nor one that had hardly begun', async () => {
    const l = await labOf(make('research', {}));
    for (const played of [0, OLD_FROM - 1])
      expect(blockOf(l, old(OLD_FROM, { lab: { core: { played } } }), 0, 1)?.cls).toBe(0);
  });
});

describe('power', () => {
  it('is 1000 without the lab, and the root of attack times defence with it', () => {
    expect([powerOf(total([]), 0), powerOf(total([{ attack: 440 }]), 0)]).toEqual([1000, 1200]);
  });

  it('takes only a little from the capped numbers, and nothing past their caps', () => {
    const at = (top: number) => powerOf(total([{ top }]), 0);
    const all = powerOf(total([{ top: 1e6, accel: 1e6, push: 1e6, steer: 1e6 }]), 0);
    expect(at(1e6)).toBe(at(2e6));
    expect(all).toBeGreaterThan(1000);
    expect(all).toBeLessThan(1100);
  });

  it('is asked for by the class and season the player races in', async () => {
    const l = await labOf(make('research', {}));
    expect(asked(l, old())).toBe(recommended(0, 1));
    expect(asked(l, old(LAB_FROM - 1))).toBeNull();
    expect(recommended(0, 1)).toBe(Math.round(foeOf(0, 1) * 0.95));
  });
});

describe('the gap after a race', () => {
  let steps: Step[];
  const save = () => old(40, { cash: 1000, reborn: 2, tier: 2, lab: { licence: { earned: 2 } } });
  const l = async () => labOf(make('licence', {}), make('mods', { next: () => steps }));
  const gap = async (kind: RaceKind = 'cup', s = save()) => gapOf(await l(), s, kind, 1);
  beforeEach(() => {
    steps = [step('a', 900), step('b', 5000), step('c', 100), step('d', 1500), step('e', 800)];
  });

  it('names three upgrades: those in reach, cheapest first, then the least short', async () => {
    expect((await gap())?.ways.map((w) => w.step.key)).toEqual(['c', 'e', 'a']);
    steps = [step('far', 5000), step('near', 1500), step('in', 1000)];
    const g = await gap();
    expect(g?.ways.map((w) => [w.step.key, w.short === 0])).toEqual([
      ['in', true],
      ['near', false],
      ['far', false],
    ]);
    expect([g?.power, g?.ways[0].after]).toEqual([1000, powerOf(total([{ attack: 100 }]), 2)]);
  });

  it('leaves out what cannot be bought today and what adds no power', async () => {
    steps = [step('shut', 10, 100, { open: false }), step('cash', 10, 0, { add: { cash: 50 } }), step('ok', 700)];
    expect((await gap())?.ways.map((w) => w.step.key)).toEqual(['ok']);
    steps = steps.slice(0, 2);
    // §3.3.219: the player is as far behind with nothing on sale; the card says nothing, the numbers do
    expect(await gap()).toMatchObject({ ways: [] });
  });

  it('is never spoken of after a race that power has no part in', async () => {
    for (const kind of ['free', 'daily', 'event', 'online', 'launch'] as const) expect(await gap(kind)).toBeNull();
    expect(await gap('shift')).not.toBeNull();
  });

  it('is not a gap within a fifth of what is asked', async () => {
    const need = recommended(2, 2);
    const at = async (p: number) => {
      const add = () => ({ attack: p - 1000, defence: p - 1000 });
      const x = await labOf(make('licence', {}), make('mods', { add, next: () => steps }));
      return [power(x, save(), 1), gapOf(x, save(), 'cup', 1) !== null];
    };
    const edge = Math.ceil(need * 0.85);
    expect(await at(edge)).toEqual([edge, false]);
    expect(await at(edge - 2)).toEqual([edge - 2, true]);
  });

  it('measures a price by whatever is furthest away', () => {
    const s = old(40, { cash: 100, lab: { core: { played: 0, data: 30, cards: { r1: 1 } } } });
    expect(shortOf(s, { cash: 100, data: 30, cards: { r1: 1 } })).toBe(0);
    expect(shortOf(s, { cash: 200, data: 40 })).toBe(0.5);
    expect(shortOf(s, { cards: { r1: 4 } })).toBe(0.75);
  });
});
