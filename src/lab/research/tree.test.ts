// G07: the numbers of research -- a race's crash data has a ceiling and falling alone is no way to earn it, all
// 300 levels do something, and a layer opens for the two reasons it should.
import { describe, expect, it } from 'vitest';
import { botInput } from '../../sim/bot';
import { CAPS } from '../../sim/build';
import { LAB_TOP } from '../../sim/classes';
import { TICK_HZ } from '../../sim/config';
import { World } from '../../sim/world';
import type { Add } from '../core/dept';
import { foeOf, toBuild, total } from '../core/build';
import { recommended } from '../core/power';
import {
  costOf,
  counted,
  dataFor,
  type Deeds,
  LAYER_CLASS,
  LAYERS,
  LEVELS,
  LINES,
  lineAdd,
  MOST,
  nextShut,
  openLayers,
  shut,
  stepAdd,
  treeAdd,
  withLevel,
} from './tree';

const deeds = (d: Partial<Deeds> = {}): Deeds => ({ falls: 0, kos: 0, shoves: 0, near: 0, ...d });
const full = Array.from({ length: LAYERS }, () => LEVELS);

/** What a bot's races are worth, on average. */
function ridden(skill: number, races: number): number {
  let sum = 0;
  for (let seed = 1; seed <= races; seed++) {
    const w = new World({ seed: seed + 900, div: seed % 3 });
    while (!w.over && w.tick < 400 * TICK_HZ) {
      botInput(w, skill, true);
      w.step();
      w.events.length = 0;
    }
    sum += dataFor({ falls: w.crashes, kos: w.kos, shoves: w.shoves, near: w.flair.near }, 1, 0);
  }
  return sum / races;
}

describe('the crash data of a race', () => {
  it('is the finish and what happened on the way', () => {
    expect(dataFor(deeds(), 1, 0)).toBe(10);
    expect(dataFor(deeds({ falls: 3, kos: 4, shoves: 1, near: 2 }), 1, 0)).toBe(10 + 9 + 16 + 3 + 2);
  });

  it('counts half in a side race, and the departments’ bonus goes on top', () => {
    expect(dataFor(deeds({ kos: 5 }), 0.5, 0)).toBe(15);
    expect(dataFor(deeds({ kos: 5 }), 1, 300)).toBe(39);
  });

  it('has a ceiling: twenty falls are worth what eight are', () => {
    expect(dataFor(deeds({ falls: 20 }), 1, 0)).toBe(dataFor(deeds({ falls: 8 }), 1, 0));
    expect(dataFor(deeds({ falls: 99, kos: 99, shoves: 99, near: 99 }), 1, 0)).toBe(10 + 24 + 40 + 30 + 10);
    expect(counted(deeds({ falls: 99, kos: 99, shoves: 99, near: 99 }))).toEqual(MOST);
  });

  it('is more for a race ridden than for one spent falling', () => {
    expect(ridden(0.7, 6)).toBeGreaterThan(dataFor(deeds({ falls: 20 }), 1, 0));
  });
});

describe('the four lines', () => {
  it('are 300 levels and 108,000 crash data', () => {
    let data = 0;
    for (let t = 1; t <= LAYERS; t++) for (let r = 1; r <= LEVELS; r++) data += costOf(t, r).data;
    expect(LINES.length * LAYERS * LEVELS).toBe(300);
    expect(LINES.length * data).toBe(108_000);
    expect(costOf(2, 3)).toEqual({ cash: 1320, data: 90 });
    expect(costOf(4, 1)).toEqual({ cash: 1584, data: 60 }); // class C's price
  });

  it('add up to what the design says', () => {
    const t = treeAdd({ structure: full, drive: full, strike: full, business: full });
    expect(t).toMatchObject({ attack: 3000, defence: 3000, wingDefence: 3000, top: 3000 });
    expect(t).toMatchObject({ cash: 300, data: 300, idle: 4, boxCards: 1 });
  });

  it('leave room under the caps for the other departments', () => {
    const t = treeAdd({ structure: full, drive: full, strike: full, business: full });
    expect(t.accel).toBeLessThanOrEqual((CAPS.accel - 1000) / 2);
    expect(t.steer).toBeLessThan((CAPS.steer - 1000) / 2);
    expect(t.bowl).toBeLessThan((CAPS.bowl - 1000) / 2);
  });

  // every level one after another, in the race it is bought for: the other departments have kept up, so the rider
  // comes to the class at the power it asks for. The drive line also with top speed at its cap.
  for (const line of LINES)
    it(`${line}: none of the 75 levels is bought for nothing`, () => {
      for (const top of line === 'drive' ? [0, 9000] : [0]) {
        let l: number[] = [];
        for (let t = 1; t <= LAYERS; t++)
          for (let r = 1; r <= LEVELS; r++) {
            const cls = LAYER_CLASS[t - 1];
            const others = recommended(cls, 0) - 1000 - 5 * 5 * ((t * (t - 1)) / 2);
            const rest: Add = { top, attack: others, defence: others };
            const seen = (x: readonly number[]) => {
              const sum = total([lineAdd(line, x), rest]);
              const b = toBuild(sum, cls, foeOf(cls, 2));
              if (line === 'strike') return b.dealt;
              if (line === 'structure') return b.taken;
              return JSON.stringify([b, sum.cash, sum.data]);
            };
            const more = withLevel(l, t);
            expect(seen(more), `${line} ${t}.${r}`).not.toBe(seen(l));
            expect(Object.values(stepAdd(line, l, t)).every((n) => n > 0)).toBe(true);
            if (top) expect(toBuild(total([lineAdd(line, more), rest]), cls, 1000).top).toBe(LAB_TOP[cls]);
            l = more;
          }
        expect(l).toEqual(full);
      }
    });

  it('give the fourth hour with layer 12 and the card with the last level', () => {
    const l = [...full];
    l[14] = 4;
    expect(lineAdd('business', l)).toMatchObject({ idle: 4, boxCards: 0 });
    expect(stepAdd('business', l, 15)).toEqual({ cash: 4, data: 4, boxCards: 1 });
  });
});

describe('a layer', () => {
  it('opens at three levels of the one under it', () => {
    expect(shut([], 1, 0)).toBeNull();
    expect(shut([], 2, 0)).toEqual({ need: 3 });
    expect(shut([2], 2, 0)).toEqual({ need: 1 });
    expect(shut([3], 2, 0)).toBeNull();
    expect(openLayers([3], 0)).toEqual([1, 2]);
    expect(openLayers([5, 3, 1], 0)).toEqual([2, 3]);
    expect(nextShut([3], 0)).toBe(3);
  });

  it('waits for its class, however much is bought under it', () => {
    expect(shut([5, 5, 5], 4, 0)).toEqual({ cls: 1 });
    expect(shut([5, 5, 5], 4, 1)).toBeNull();
    expect(openLayers([5, 5, 5], 0)).toEqual([]);
    for (let t = 1; t <= LAYERS; t++) {
      const cls = LAYER_CLASS[t - 1];
      expect(shut(full, t, cls)).toBeNull();
      if (cls) expect(shut(full, t, cls - 1)).toEqual({ cls });
    }
    expect(nextShut(full, 6)).toBeNull();
  });
});
