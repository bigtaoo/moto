// G11: what the gear store may never do: lose a piece, weigh the save down, or push the race past its limits.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { CAPS } from '../../sim/build';
import { LAB_TOP } from '../../sim/classes';
import { toBuild, total } from '../core/build';
import { coreOf, hasPart } from '../core/state';
import { give } from '../core/wallet';

const h = vi.hoisted(() => ({ events: [] as [string, Record<string, unknown>][] }));
vi.mock('../../funnel', () => ({ event: (n: string, m: Record<string, unknown>) => h.events.push([n, m]) }));

const { Lab } = await import('../core/run');
const { grant, grantPieces } = await import('./grant');
const { fused, levelPrice, mainOf, pack, roll, unpack, worth } = await import('./piece');
const R = await import('./rules');
const { charmOf, outfitAdd, setAdd } = await import('./stats');
const { collect, roomOf, storeOf, waitingOf, wornOf } = await import('./store');
const T = await import('./table');

type P = import('./piece').Piece;

beforeEach(() => {
  h.events.length = 0;
});

/** The same dice every time. */
function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 48271) % 2147483647;
    return a / 2147483647;
  };
}
const piece = (slot: number, q = 0, set = 0, lines: number[] = []): P => ({ slot, q, set, lines, washes: 0 });
const last = () => h.events[h.events.length - 1];
const again = (s: Save): Save => parseSave(JSON.stringify(s));
/** A save with the store open and nothing in it. */
function open(cash = 0): Save {
  const s = parseSave(JSON.stringify({ v: 7, races: 60, played: 60, cash }));
  storeOf(s);
  return s;
}
const all = (s: Save): P[] => {
  const g = storeOf(s);
  return [...g.worn, ...g.bag].flatMap((n) => unpack(n) ?? []);
};
/** Everything there is, in common pieces. */
const value = (s: Save): number => all(s).reduce((n, p) => n + worth(p), 0);

describe('a piece', () => {
  it('is one whole number, and comes back out of it as it was', () => {
    const rng = dice(7);
    for (let i = 0; i < 2000; i++) {
      const p = { ...roll(i % 7, rng), washes: i % 64 };
      const n = pack(p);
      expect(Number.isSafeInteger(n)).toBe(true);
      expect(unpack(n)).toEqual(p);
    }
  });

  it('that is not one is none', () => {
    for (const n of [null, undefined, 'x', -1, 1.5, Number.NaN, 1e15, {}, []]) expect(unpack(n)).toBeNull();
    // twins and lines its quality has no room for go
    expect(unpack(pack(piece(0, 6, 0, [3, 3, 1])))?.lines).toEqual([3, 1]);
    expect(unpack(pack(piece(0, 0, 0, [3])))?.lines).toEqual([]);
  });

  it('comes in the quality its class says, about as often as it says', () => {
    for (const [cls, at] of T.DROPS.entries()) {
      const rng = dice(11 + cls);
      let sum = 0;
      for (let i = 0; i < 4000; i++) {
        const p = roll(cls, rng);
        expect(p.lines).toHaveLength(T.LINES_AT[p.q]);
        sum += p.q;
      }
      expect(sum / 4000).toBeCloseTo(at, 1);
    }
    // a class nobody has heard of is the nearest there is
    expect(roll(99, () => 0.5).q).toBe(2);
    expect(roll(-1, () => 0.5).q).toBe(0);
    expect(roll(Number.NaN, () => 0.5).q).toBe(0);
  });
});

describe('merging', () => {
  it('takes three and gives one of the next, with the set and the lines of the first', () => {
    const a = piece(2, 2, 3, [5]);
    expect(fused(a, () => 0)).toMatchObject({ slot: 2, q: 3, set: 3, lines: [5] });
    expect(fused(piece(2, 3, 3, [5]), () => 0).lines).toEqual([5, 0]);
  });

  it('loses nothing: what goes in comes out, whatever was won', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = open();
      const rng = dice(seed);
      grant(s, 90, seed % 7, 'rally.stage', rng);
      const before = value(s);
      const could = R.merges(storeOf(s));
      const got = R.mergeAll(s, rng);
      expect(value(s)).toBe(before);
      expect([got?.n ?? 0, R.merges(storeOf(s))]).toEqual([could, 0]);
      expect(all(s).length).toBe(90 - 2 * could);
    }
  });

  it('makes a prototype of 729 commons', () => {
    const s = open();
    grantPieces(s, Array(729).fill(piece(1)), 'rally.stage');
    R.mergeAll(s);
    expect(all(s).map((p) => p.q)).toEqual([6]);
    expect(R.mergeAll(s)).toBeNull();
    expect(R.partners(storeOf(s), 'b0')).toBeNull();
  });

  it('makes what is worn better where it is, and never uses it up', () => {
    const s = open();
    grantPieces(s, [piece(2, 1, 4), piece(2, 1, 0), piece(2, 1, 1)], 'rally.stage');
    R.wear(s, 0);
    const got = R.mergeAll(s);
    expect(got).toMatchObject({ n: 1, at: 'w2', best: { q: 2, set: 4 } });
    expect(storeOf(s).bag).toEqual([]);
    expect(last()).toEqual(['gear_merge', { n: 1, best: 2, all: 1 }]);
  });

  it('of one piece uses the least two like it, and says where it is now', () => {
    const s = open();
    const own = { ...piece(0, 2, 1, [4]), washes: 3 };
    grantPieces(s, [piece(0, 2, 0, [1]), piece(0, 2, 2, [2]), piece(5), own, piece(0, 2, 1, [9])], 'rally.stage');
    // the one rolled again is kept as long as there are others
    expect(R.partners(storeOf(s), 'b4')?.includes(3)).toBe(false);
    const got = R.mergeOne(s, 'b3', () => 0);
    expect(got).toMatchObject({ n: 1, best: { q: 3, set: 1, lines: [4] } });
    expect(R.pieceAt(storeOf(s), got?.at ?? 'b9')).toMatchObject({ slot: 0, q: 3, set: 1 });
    expect(all(s)).toHaveLength(3);
    expect(R.mergeOne(s, 'b0')).toBeNull();
    expect(R.mergeOne(s, 'b99')).toBeNull();
  });
});

describe('the backpack', () => {
  it('that is full lets the rest wait, and loses none of 500', () => {
    const s = open();
    const rng = dice(3);
    for (let i = 0; i < 50; i++) grant(s, 10, 2, 'rally.stage', rng);
    const bag = storeOf(s).bag.length;
    expect(bag).toBeGreaterThan(roomOf(s));
    expect(waitingOf(s)).toBe(bag - T.BAG);
    // the dice are the same, so what was given is known
    const same = dice(3);
    let given = 0;
    const slim = open();
    for (let i = 0; i < 50; i++) for (const p of grant(slim, 10, 2, 'rally.stage', same)) given += worth(p);
    expect(value(s)).toBe(given);
    expect(value(again(s))).toBe(given);
  });

  it('is emptied by one tap, what waits and all', () => {
    const s = open();
    grant(s, 200, 0, 'rally.stage', dice(5));
    R.mergeAll(s);
    expect(waitingOf(s)).toBe(0);
  });

  it('has ten places more from the dummy at level 40', () => {
    const s = open();
    expect(roomOf(s)).toBe(40);
  });

  it('keeps the save small over 300 hours, merged or left alone', () => {
    for (const tidy of [true, false]) {
      const s = open();
      const rng = dice(9);
      // 5.4 an hour (docs/养成系统方案.md §5.6), the class rising all the way
      for (let i = 0; i < 300 * 5.4; i++) {
        grant(s, 1, Math.min(6, Math.floor(i / 230)), 'rally.stage', rng);
        if (tidy && i % 10 === 0) {
          R.mergeAll(s, rng);
          R.wearBest(s);
        }
      }
      s.reborn = 6;
      for (let i = 0; i < 6; i++) storeOf(s).lv[i] = T.TOP_LEVEL;
      const size = JSON.stringify(s.lab.gear).length + JSON.stringify(coreOf(s).gear).length;
      expect(size, `tidy ${tidy}`).toBeLessThan(6000);
    }
  });

  it('reads a broken part as what is left of it', () => {
    const good = pack(piece(3, 1));
    const s = parseSave(
      JSON.stringify({
        v: 7,
        races: 60,
        lab: { gear: { worn: [good, 7e12, 'x', good], bag: [good, null, -4], lv: 'no' } },
      }),
    );
    expect(storeOf(s)).toMatchObject({
      worn: [null, null, null, good, null, null],
      bag: [good],
      lv: [0, 0, 0, 0, 0, 0],
    });
    const t = parseSave(JSON.stringify({ v: 7, lab: { gear: { worn: 4, bag: {}, lv: [-1, 1e9, 2.5, 7] } } }));
    expect(storeOf(t).bag).toEqual([]);
    expect(storeOf(t).lv.every((n) => Number.isInteger(n) && n >= 0 && n <= T.LEVELS_WAS[0])).toBe(true);
    expect(() => R.rules.next?.(t, 60)).not.toThrow();
  });
});

describe('what it does in a race', () => {
  /** Six prototypes of one set, every line the same kind of thing, every slot at the top. */
  const outfit = (set: number, lines: number[]) =>
    outfitAdd(
      T.SLOTS.map((_, i) => piece(i, 6, set, lines)),
      Array(6).fill(T.TOP_LEVEL),
    );
  const id = (x: string): number => T.LINES.findIndex((l) => l.id === x);

  it('cannot shove past the limit, whatever else the player has', () => {
    const most = outfit(3, [id('push'), id('attack'), id('both')]);
    expect(most.push).toBe(6 * 20 + 2 * 30);
    for (const others of [0, 100, 200, 300, 900])
      for (let cls = 0; cls < 7; cls++)
        expect(toBuild(total([most, { push: others }]), cls, 1000).push).toBeLessThanOrEqual(CAPS.push);
    // gear on its own does not even get there
    expect(1000 + (most.push ?? 0)).toBeLessThan(CAPS.push);
  });

  it('cannot outrun the class, nor pass any other limit', () => {
    const most = [outfit(4, [id('top'), id('accel'), id('swift')]), outfit(2, [id('steer'), id('chain'), id('bowl')])];
    for (let cls = 0; cls < 7; cls++) {
      const b = toBuild(total([...most, ...most, ...most]), cls, 1000);
      expect(b.top).toBeLessThanOrEqual(LAB_TOP[cls]);
      for (const k of ['accel', 'steer', 'push', 'chain', 'bowl'] as const) expect(b[k]).toBeLessThanOrEqual(CAPS[k]);
    }
  });

  it('has a side number for the levels of the capped slots', () => {
    const at = (lv: number) => outfitAdd([null, null, null, null, piece(4), piece(5, 0, 1)], Array(6).fill(lv));
    expect(at(0)).toEqual({ top: 200, accel: 10, steer: 5 });
    expect(at(T.TOP_LEVEL)).toEqual({ top: 200, attack: 100, accel: 10, steer: 5, defence: 100 });
  });

  it('counts sets at two, four and six, and hangs the charm at four', () => {
    expect(setAdd('site', 1)).toEqual({});
    expect(setAdd('site', 2)).toEqual({ attack: 40, defence: 40 });
    expect(setAdd('site', 4)).toEqual({ attack: 100, defence: 100, push: 30 });
    expect(setAdd('site', 6)).toEqual({ attack: 200, defence: 200, push: 60 });
    const worn = (n: number) => T.SLOTS.map((_, i) => piece(i, 0, i < n ? 1 : 2));
    expect([3, 4, 6].map((n) => charmOf(worn(n)))).toEqual([null, 'kitchen', 'kitchen']);
    expect(charmOf(worn(2))).toBe('office');
    expect(charmOf(Array(6).fill(null))).toBeNull();
  });
});

describe('wearing', () => {
  it('swaps with the backpack and loses nothing', () => {
    const s = open();
    grantPieces(s, [piece(1), piece(1, 1)], 'rally.stage');
    expect([R.wear(s, 0), R.wear(s, 0), R.wear(s, 9)]).toEqual([true, true, false]);
    expect(wornOf(storeOf(s))[1]?.q).toBe(1);
    expect(all(s)).toHaveLength(2);
  });

  it('takes the best of everything, and then has nothing left to say', () => {
    const s = open();
    grant(s, 40, 3, 'rally.stage', dice(21));
    expect(R.wearBest(s)).toBe(6);
    expect([R.betters(storeOf(s)), R.wearBest(s)]).toEqual([[], 0]);
    for (const p of all(s)) expect(p.q).toBeLessThanOrEqual(Math.max(...wornOf(storeOf(s)).map((x) => x?.q ?? 0)));
  });
});

describe('levels', () => {
  const dressed = (cash: number): Save => {
    const s = open(cash);
    grantPieces(s, [piece(0)], 'rally.stage');
    R.wear(s, 0);
    return s;
  };

  it('come to about 2.75 million a slot, the class in it, and open cheap in every class', () => {
    let sum = 0;
    for (let n = 1; n <= T.TOP_LEVEL; n++) sum += levelPrice(n);
    expect(sum / 1e6).toBeCloseTo(2.75, 1);
    // §3.3.212: the first one a new licence brings is never dearer than the last one before it
    for (const top of T.LEVELS.slice(0, -1)) expect(levelPrice(top + 1)).toBeLessThan(levelPrice(top));
  });

  it('cost a dollar at the least, so none is free, and never less than the one before in a class (§3.3.247)', () => {
    for (let n = 1; n <= T.TOP_LEVEL; n++) {
      expect(levelPrice(n), `${n}`).toBeGreaterThanOrEqual(1);
      if (n > 1 && !T.LEVELS.includes(n - 1)) expect(levelPrice(n), `${n}`).toBeGreaterThanOrEqual(levelPrice(n - 1));
    }
  });

  it('each add something to see, on the commonest piece too (§3.3.212)', () => {
    for (const slot of T.SLOTS.keys())
      for (let lv = 1; lv <= T.TOP_LEVEL; lv++)
        expect(JSON.stringify(mainOf(slot, 0, lv)), `${slot} ${lv}`).not.toBe(JSON.stringify(mainOf(slot, 0, lv - 1)));
  });

  it('are bought all together or not at all, and stop at the class', () => {
    const s = dressed(1e6);
    expect(R.levelsAhead(s, 0, 10)).toMatchObject({ n: 10 });
    const { cash } = R.levelsAhead(s, 0, 3);
    expect(R.enhance(s, 0, 3)).toBe(true);
    expect([storeOf(s).lv[0], s.cash]).toEqual([3, 1e6 - cash]);
    expect(last()).toEqual(['gear_up', { slot: 'helmet', to: 3, n: 3, cash }]);
    expect(R.levelsAhead(s, 0, 100).n).toBe(R.topLevel(s) - 3);
    R.enhance(s, 0, 100);
    expect([storeOf(s).lv[0], R.enhance(s, 0)]).toEqual([R.topLevel(s), false]);
    expect(R.enhance(s, 1)).toBe(false); // nothing worn there
  });

  it('cost nothing when there is not the cash', () => {
    const s = dressed(0);
    expect([R.enhance(s, 0), s.cash, storeOf(s).lv[0]]).toEqual([false, 0, 0]);
  });
});

describe('a line', () => {
  it('is rolled again for cash that grows with every time, and is never one it has', () => {
    const s = open(1e6);
    grantPieces(s, [piece(2, 6, 0, [0, 1, 2])], 'rally.stage');
    const paid: number[] = [];
    for (let i = 0; i < 5; i++) {
      const was = s.cash;
      expect(R.reroll(s, 'b0', 1)).toBe(true);
      paid.push(was - s.cash);
      const p = R.pieceAt(storeOf(s), 'b0') as P;
      expect([new Set(p.lines).size, p.lines[0], p.lines[2], p.washes]).toEqual([3, 0, 2, i + 1]);
    }
    expect(paid[0]).toBe(T.REROLL);
    for (let i = 1; i < 5; i++) expect(paid[i] / paid[i - 1]).toBeCloseTo(T.REROLL_GROWS, 1);
    expect([R.reroll(s, 'b0', 3), R.reroll(s, 'b7', 0)]).toEqual([false, false]);
    expect(last()?.[0]).toBe('gear_line');
  });

  it('is not touched when there is no cash', () => {
    const s = open(100);
    grantPieces(s, [piece(2, 2, 0, [0])], 'rally.stage');
    expect([R.reroll(s, 'b0', 0), R.pieceAt(storeOf(s), 'b0')?.lines]).toEqual([false, [0]]);
  });
});

describe('through the lab', () => {
  const lab = new Lab([{ id: 'gear', rules: () => Promise.resolve({ rules: R.rules }) }]);

  it('opens with three gloves and one merge to make', async () => {
    const s = parseSave(JSON.stringify({ v: 7, races: 25, played: 25, cash: 5000 }));
    expect(R.rules.dot?.(s, 25)).toBe(0);
    expect([hasPart(s, 'gear'), R.rules.add?.(s, 25), R.rules.next?.(s, 25)]).toEqual([false, {}, []]);
    // won before the store opened: in the ledger, then in the backpack
    grantPieces(s, [piece(0, 1)], 'rally.stage');
    expect([hasPart(s, 'gear'), coreOf(s).gear.length]).toEqual([false, 1]);
    await lab.preload();
    lab.enter(s, 25);
    expect(storeOf(s).bag).toHaveLength(4);
    expect(R.rules.dot?.(s, 25)).toBe(3); // the merge, and a helmet and gloves to put on
    R.mergeAll(s);
    R.wearBest(s);
    expect(R.rules.dot?.(s, 25)).toBe(0);
    const steps = R.rules.next?.(s, 25) ?? [];
    expect(steps.map((x) => x.key)).toEqual(['helmet.10', 'gloves.10']);
    expect(steps[0].cost.cash).toBe(R.levelsAhead(s, 0, 10).cash);
    expect(steps[0].add.defence).toBeCloseTo(1.3, 9);
    expect(R.rules.add?.(s, 25)).toEqual({ attack: 80, defence: 80 });
  });

  it('brings in what a race gave', () => {
    const s = open();
    give(s, { gear: [pack(piece(4))] }, 'rally.stage');
    R.rules.settle?.(s, { kind: 'cup' } as never);
    expect([storeOf(s).bag.length, coreOf(s).gear.length]).toEqual([1, 0]);
  });
});

describe('what the save may say (§3.3.206)', () => {
  const read = (reborn: number, lv: unknown[], gear: number[] = []): Save =>
    parseSave(
      JSON.stringify({ v: 7, reborn, races: 60, lab: { gear: { lv, top: T.TOP_LEVEL }, core: { played: 60, gear } } }),
    );

  it('a slot stands no higher than the licence lets it, or let it until X05', () => {
    T.LEVELS_WAS.forEach((was, reborn) => {
      const top = Math.max(was, T.LEVELS[reborn]);
      expect(storeOf(read(reborn, [T.TOP_LEVEL, 1e6, top, top - 1, 0, 3])).lv).toEqual([top, top, top, top - 1, 0, 3]);
    });
  });

  it('levels bought when there were a hundred are four each now, once (§3.3.212)', () => {
    const s = parseSave(JSON.stringify({ v: 7, reborn: 6, races: 60, lab: { gear: { lv: [7, 0, 100, 55] } } }));
    expect(storeOf(s).lv).toEqual([28, 0, 400, 220, 0, 0]);
    expect(storeOf(again(s)).lv).toEqual([28, 0, 400, 220, 0, 0]);
    // and never past the licence
    const d = parseSave(JSON.stringify({ v: 7, races: 60, lab: { gear: { lv: [10, 25] } } }));
    expect(storeOf(d).lv).toEqual([40, 40, 0, 0, 0, 0]);
  });

  it('gear that waited in the ledger all comes in, however much of it', () => {
    const s = read(0, [], Array(450).fill(pack(piece(0, 0))));
    let n = 0;
    collect(s, () => 0);
    expect(coreOf(s).gear).toEqual([]);
    // three of a kind become one of the next: count back what each was made of
    for (const p of storeOf(s).bag) n += 3 ** (unpack(p)?.q ?? 0);
    expect(n).toBe(450);
  });
});
