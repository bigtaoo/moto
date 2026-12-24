// The bounty hunt (G21): its boss never comes off, what it loses is the score, and the same ride scores the same.
import { describe, expect, it } from 'vitest';
import { PLAIN, through } from './build';
import { botInput } from './bot';
import { crash, knockOff } from './combat';
import * as C from './config';
import { hashState } from './hash';
import { HUNT } from './hunt';
import { playReplay, Recorder } from './replay';
import type { CrashCause, SimEvent, WorldOpts } from './types';
import { World } from './world';

const at = (over: Partial<WorldOpts> = {}, who = 1, hp = 2000): WorldOpts => ({
  seed: 5,
  div: 0,
  tier: 1,
  length: 6500,
  vehicle: 3,
  upgrades: { top: 4, steer: 3, hp: 3 },
  hunt: { who, hp },
  ...over,
});

/** A bot's hunt for `ticks`, or to its end. */
function ride(w: World, ticks = Infinity, each?: (ev: SimEvent[]) => void): World {
  for (let i = 0; i < ticks && !w.over; i++) {
    botInput(w);
    w.step();
    each?.(w.events);
    w.events.length = 0;
  }
  return w;
}

const hunt = (w: World) => {
  if (!w.hunt) throw new Error('not a hunt');
  return w.hunt;
};

// If one of these changes, either the change was meant (bump SIM_VERSION and update them) or something broke.
const GOLDEN: Record<number, [who: number, hash: string, score: number]> = {
  0: [1, '7f6aee40', 15100],
  1: [3, '6d164ef1', 13003],
  2: [4, '428a29da', 20300],
  3: [7, '7139dfce', 11503],
  4: [6, '88099068', 10900],
  9: [5, '4289ebe8', 13200],
};
const over = (d: string): Partial<WorldOpts> => (+d > 4 ? { div: 0, road: +d } : { div: +d });

describe('a hunt', () => {
  it.each(Object.keys(GOLDEN))('on road %s has its golden hash and score, and replays to them', (d) => {
    const [who, hash, score] = GOLDEN[+d];
    const o = at(over(d), who);
    const w = new World(o);
    const rec = new Recorder(o);
    while (!w.over) {
      botInput(w);
      rec.capture(w);
      w.step();
      w.events.length = 0;
    }
    expect([hashState(w), hunt(w).score]).toEqual([hash, score]);
    expect(playReplay(rec.finish(w))).toMatchObject({ ok: true, hash });
  });

  it('is ninety seconds long, wherever the player is', () => {
    const w = ride(new World(at()));
    expect(w.time).toBeCloseTo(HUNT.secs, 1);
    expect(w.player.finished).toBe(false);
    const still = new World(at());
    while (!still.over) still.step();
    expect(still.time).toBeCloseTo(HUNT.secs, 1);
  });

  it('is the boss, two of its crew and nobody else', () => {
    const w = new World(at({}, 6));
    expect(w.boss).toBe(6);
    expect(w.riders.filter((r) => !r.isPlayer && r.state === 'ride').map((r) => r.id)).toEqual([1, 6, 7]);
    expect(w.racers).toBe(4);
    ride(w, 1500);
    expect(w.riders.filter((r) => !r.thug && r.state === 'away').map((r) => r.id)).toEqual([2, 3, 4, 5]);
    expect(w.riders.some((r) => r.thug && r.state !== 'away')).toBe(false);
    expect(w.patrol.active).toBe(false);
  });

  it('is not one without the option, nor on a shift', () => {
    expect('hunt' in new World({ ...at(), hunt: undefined })).toBe(false);
    expect(new World(at({ chase: true })).hunt).toBeUndefined();
  });
});

describe('its boss', () => {
  it.each([1, 2, 3, 4, 5, 6, 7])('number %i never comes off, and staggers', (who) => {
    let off = 0;
    let shrugs = 0;
    const w = new World(at({ div: who % 5, seed: who * 77 }, who));
    ride(w, Infinity, (ev) => {
      if (w.riders[who].state !== 'ride') off++;
      for (const e of ev) if (e.type === 'shrug' || (e.type === 'hit' && e.to === who)) shrugs++;
    });
    expect(off).toBe(0);
    expect(shrugs).toBeGreaterThan(0);
  });

  it('only staggers at whatever throws another rider off', () => {
    const causes: CrashCause[] = ['ko', 'car', 'wall', 'cones', 'oil', 'cow', 'puddle'];
    for (const c of causes) {
      const w = ride(new World(at()), 200);
      const b = w.riders[1];
      crash(w, b, c, 4);
      expect(b.state).toBe('ride');
      expect(b.stagT).toBeGreaterThan(0);
      expect(w.events.filter((e) => e.type === 'crash')).toEqual([]);
      const mate = w.riders[2];
      mate.state = 'ride';
      crash(w, mate, c, 4);
      expect(mate.state).toBe('down');
    }
  });

  it('is worth points when the player knocked it into something, and nothing when it rode there itself', () => {
    const w = ride(new World(at()), 200);
    const b = w.riders[1];
    const h = hunt(w);
    h.safeT = 0;
    b.shoveT = 0;
    const was = h.score;
    crash(w, b, 'car', 4);
    expect(h.score).toBe(was);
    h.safeT = 0;
    b.shoveT = 10;
    b.hitBy = 0;
    crash(w, b, 'car', 4);
    expect(h.score).toBe(was + HUNT.bump * HUNT.point);
    expect(h.bumps).toBeGreaterThan(0);
    // still sliding off that one
    b.shoveT = 10;
    crash(w, b, 'wall', 4);
    expect(h.score).toBe(was + HUNT.bump * HUNT.point);
  });

  it('is worth no more knocked off than knocked into a car', () => {
    const w = ride(new World(at()), 200);
    const h = hunt(w);
    h.safeT = 0;
    w.riders[1].hitBy = 0;
    const was = h.score;
    knockOff(w, w.riders[1], w.player);
    expect(h.score).toBe(was + HUNT.bump * HUNT.point);
    expect(w.player.state).toBe('ride');
    expect(w.kos).toBe(0);
  });

  it('starts another bar when one runs out, the rest of the blow off the new one', () => {
    const flips: number[] = [];
    const w = new World(at({}, 1, 250));
    ride(w, Infinity, (ev) => {
      for (const e of ev) if (e.type === 'huntBar') flips.push(e.bars);
    });
    const h = hunt(w);
    expect(h.bars).toBeGreaterThan(1);
    expect(flips).toEqual(Array.from({ length: h.bars }, (_, i) => i + 1));
    expect(h.score).toBe(h.bars * h.hp + (h.hp - h.left));
    expect(h.left).toBeGreaterThan(0);
  });

  it('waits for a player on the ground, and is in reach again soon after', () => {
    const w = ride(new World(at()), 360);
    crash(w, w.player, 'car', 3);
    const from = w.tick;
    while (w.player.state !== 'ride') w.step();
    expect(w.riders[1].z - w.player.z).toBeLessThan(25);
    const up = w.tick;
    while (w.targetFor(w.player)?.id !== 1) ride(w, 1);
    expect(w.tick - up).toBeLessThan(6 * C.TICK_HZ);
    expect(up - from).toBeGreaterThan(2 * C.TICK_HZ);
  });
});

describe('what a build does in one', () => {
  const sum = (dealt: number, foe = 1000) => {
    let n = 0;
    for (let seed = 1; seed <= 6; seed++)
      n += hunt(ride(new World(at({ seed, build: { ...PLAIN, dealt, taken: through(foe) } })))).score;
    return n;
  };

  it('knocks off more the harder it hits', () => {
    const a = sum(1000);
    expect(sum(1300)).toBeGreaterThan(a);
    expect(sum(700)).toBeLessThan(a);
  });

  it('is the same to the point for the same inputs', () => {
    expect(sum(1130)).toBe(sum(1130));
  });
});
