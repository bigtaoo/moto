import { describe, expect, it } from 'vitest';
import { World } from './world';
import { addHeat, knockOff } from './combat';
import { botInput } from './bot';
import * as LAW from './law';
import type { SimEvent } from './types';

/** §3.3.110: the race's side of the pit's bribe (WorldOpts.heatCap) and teammate (WorldOpts.wingman). */

function ride(w: World): SimEvent[] {
  const ev: SimEvent[] = [];
  for (let i = 0; i < 30 * 400 && !w.over; i++) {
    botInput(w, 0.8);
    w.step();
    ev.push(...w.events);
    w.events.length = 0;
  }
  return ev;
}

describe('the bribe', () => {
  it('holds the heat at its cap, and leaves it alone when nobody paid', () => {
    const paid = new World({ seed: 5, heatCap: 1 });
    addHeat(paid, 5);
    expect(paid.heat).toBe(1);
    const not = new World({ seed: 5 });
    addHeat(not, 5);
    expect(not.heat).toBe(LAW.HEAT.max);
  });
});

describe('the teammate', () => {
  it('rides only when hired, and never in a security shift', () => {
    expect(new World({ seed: 5 }).riders.some((r) => r.ally)).toBe(false);
    expect(new World({ seed: 5, wingman: true }).riders.filter((r) => r.ally)).toHaveLength(1);
    expect(new World({ seed: 5, wingman: true, chase: true }).riders.some((r) => r.ally)).toBe(false);
  });

  it('is not in the race: not counted, never placed, and never the boss', () => {
    const plain = new World({ seed: 9, boss: true });
    const w = new World({ seed: 9, boss: true, wingman: true });
    expect(w.racers).toBe(plain.racers);
    expect(w.boss).toBe(plain.boss);
    ride(w);
    const m = w.riders.find((r) => r.ally);
    expect(w.over).toBe(true);
    expect(m?.place).toBe(0);
    expect(w.riders.filter((r) => r.place > 0)).toHaveLength(w.racers);
  });

  it('knocks rivals off for the player, but the knockout is not theirs', () => {
    const w = new World({ seed: 4, wingman: true });
    const m = w.riders.find((r) => r.ally);
    if (!m) throw new Error('no teammate');
    const v = w.riders[1];
    knockOff(w, v, m);
    expect(v.state).toBe('down');
    expect(w.kos).toBe(0);
    expect(v.koByPlayer).toBe(0);
  });

  it('never trades blows with the player, and blocks for them', () => {
    let blocks = 0;
    for (const seed of [2, 7, 11, 19]) {
      const w = new World({ seed, wingman: true, div: 1 });
      const m = w.riders.find((r) => r.ally);
      if (!m) throw new Error('no teammate');
      const ev = ride(w);
      const hits = ev.filter((e) => e.type === 'hit') as Extract<SimEvent, { type: 'hit' }>[];
      const pair = (a: number, b: number) => (a === 0 && b === m.id) || (a === m.id && b === 0);
      expect(hits.some((h) => pair(h.from, h.to))).toBe(false);
      blocks += hits.filter((h) => h.from === m.id).length;
    }
    expect(blocks).toBeGreaterThan(0);
  });
});
