import { describe, it, expect } from 'vitest';
import { World } from './world';
import { botInput } from './bot';
import * as C from './config';
import {
  CD,
  LAUNCH_ACCEL,
  LAUNCH_SECS,
  SCAV_SWING,
  TRAIT_OF,
  WEAVE_PERIOD,
  firstCup,
  picksFights,
  traitAccel,
  traitKeen,
  weave,
} from './traits';
import type { Trait } from './types';

/** Every 'trait' event of one race the bot rides at `skill`, as [tick, rider, trait]. */
function moments(seed: number, skill: number, rookie?: number): [number, number, Trait][] {
  const w = new World({ seed, rookie });
  const out: [number, number, Trait][] = [];
  while (!w.over && w.tick < C.TIME_CAP_S * C.TICK_HZ) {
    botInput(w, skill);
    w.step();
    for (const e of w.events.splice(0)) if (e.type === 'trait') out.push([w.tick, e.rider, e.trait]);
  }
  return out;
}

describe('rival habits (3.3.108)', () => {
  it('each rival rides with its own habit, in roster order; the player and the thugs with none', () => {
    const w = new World({ seed: 3 });
    expect(w.riders.slice(1, 1 + TRAIT_OF.length).map((r) => r.trait)).toEqual([...TRAIT_OF]);
    expect(new Set(TRAIT_OF).size).toBe(C.ROSTER.length);
    expect(w.player.trait).toBe('none');
    for (const r of w.riders) if (r.thug) expect(r.trait).toBe('none');
  });

  it('a weave swings the whole way either side, and two weavers are out of step', () => {
    const p = Math.round(WEAVE_PERIOD * C.TICK_HZ);
    const a = Array.from({ length: p }, (_, t) => weave(t, 2));
    expect(Math.min(...a)).toBeCloseTo(-1, 1);
    expect(Math.max(...a)).toBeCloseTo(1, 1);
    for (const v of a) expect(Math.abs(v)).toBeLessThanOrEqual(1);
    expect(weave(0, 2)).not.toBe(weave(0, 3));
  });

  it('the flincher starts no fight but hits back at whoever hit it', () => {
    const w = new World({ seed: 1 });
    const nugget = w.riders[1 + TRAIT_OF.indexOf('flincher')];
    const bumper = w.riders[1];
    expect(picksFights(nugget, w.player)).toBe(false);
    nugget.hitBy = w.player.id;
    expect(picksFights(nugget, w.player)).toBe(true);
    expect(picksFights(nugget, bumper)).toBe(false);
    expect(picksFights(bumper, w.player)).toBe(true);
  });

  it("a new player's first cup keeps the habits but takes the bursts of speed and the armed keenness out", () => {
    const cup = new World({ seed: 1, rookie: 0 });
    const later = new World({ seed: 1, rookie: C.AI.firstCupBand.races });
    const career = new World({ seed: 1 });
    expect(firstCup(cup)).toBe(true);
    expect(firstCup(later)).toBe(false);
    expect(firstCup(career)).toBe(false);
    expect(firstCup(new World({ seed: 1, rookie: 0, chase: true }))).toBe(false);
    expect(traitAccel(career, 'launcher')).toBe(LAUNCH_ACCEL);
    expect(traitAccel(cup, 'launcher')).toBe(1);
    expect(traitAccel(career, 'cutter')).toBe(1);
    const crumple = career.riders[1 + TRAIT_OF.indexOf('scavenger')];
    expect(traitKeen(career, crumple)).toBe(1);
    crumple.weapon = 'bat';
    expect(traitKeen(career, crumple)).toBe(SCAV_SWING);
    const cupCrumple = cup.riders[1 + TRAIT_OF.indexOf('scavenger')];
    cupCrumple.weapon = 'bat';
    expect(traitKeen(cup, cupCrumple)).toBe(1);
  });

  it('the launcher has its moment off the line, once', () => {
    const torque = 1 + TRAIT_OF.indexOf('launcher');
    const m = moments(5, 1).filter(([, who]) => who === torque);
    expect(m.length).toBeGreaterThan(0);
    expect(m[0][0]).toBeLessThan((C.COUNTDOWN_S + LAUNCH_SECS) * C.TICK_HZ + 1);
  });

  it('big moments come at most once per cooldown per rider, from rivals only, and most habits show in a few races', () => {
    const cd = Math.round(CD * C.TICK_HZ);
    const seen = new Set<Trait>();
    for (const [seed, skill, rookie] of [
      [1, 1, undefined],
      [2, 0.6, undefined],
      [3, 0.6, 0],
      [4, 1, 5],
    ] as const) {
      const last = new Map<number, number>();
      for (const [tick, who, trait] of moments(seed, skill, rookie)) {
        expect(who).toBeGreaterThanOrEqual(1);
        expect(who).toBeLessThanOrEqual(TRAIT_OF.length);
        expect(trait).toBe(TRAIT_OF[who - 1]);
        const before = last.get(who);
        if (before !== undefined) expect(tick - before).toBeGreaterThanOrEqual(cd);
        last.set(who, tick);
        seen.add(trait);
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(5);
  });
});
