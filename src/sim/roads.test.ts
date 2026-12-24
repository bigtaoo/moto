import './classParts'; // the class rules, which come with the lab (classSlot.ts)
import { describe, expect, it } from 'vitest';
import { PLAIN, through } from './build';
import { botInput } from './bot';
import { CLASSES } from './classes';
import { TICK_HZ } from './config';
import { hashState } from './hash';
import { DIVISIONS, stage } from './ladder';
import { PUDDLE } from './puddles';
import { playReplay, Recorder } from './replay';
import { CLASS_ROADS, CLASS_RULES, NEW_ROADS, NIGHT, OLD_ROADS } from './roads';
import type { WorldOpts } from './types';
import { World } from './world';

const block = (cls: number, tier: number) => {
  const foe = CLASSES[cls].foe[tier];
  return { ...PLAIN, dealt: foe, taken: through(foe) };
};
const at = (cls: number, over: Partial<WorldOpts> = {}): WorldOpts => ({
  seed: 5,
  div: 0,
  tier: 1,
  cls,
  build: block(cls, over.tier ?? 1),
  upgrades: { top: 10, steer: 4, hp: 4 },
  ...over,
});
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};

describe('the roads of the licence classes (G18a)', () => {
  it('leaves class D its five, key for key', () => {
    for (let d = 0; d < 5; d++)
      for (let t = 0; t < 3; t++) {
        const s = stage(d, t);
        expect(s.env).toBe(DIVISIONS[d].env);
        expect(Object.keys(s).slice(0, 9)).toEqual(Object.keys(DIVISIONS[d]));
      }
  });

  it('puts the new road first, moves the rest down one, and drops the oldest', () => {
    const env = (cls: number) => [0, 1, 2, 3, 4].map((d) => stage(d, 0, 0, cls).env);
    expect(env(0)).toEqual(['meadow', 'desert', 'autumn', 'snow', 'dusk']);
    expect(env(1)).toEqual(['harbour', 'desert', 'autumn', 'snow', 'dusk']);
    expect(env(2)).toEqual(['lot', 'harbour', 'autumn', 'snow', 'dusk']);
    expect(env(3)).toEqual(['airport', 'lot', 'harbour', 'snow', 'dusk']);
    expect(env(4)).toEqual(['park', 'airport', 'lot', 'harbour', 'dusk']);
    expect(env(5)).toEqual(['track', 'park', 'airport', 'lot', 'harbour']);
    for (const five of CLASS_ROADS) expect(new Set(five).size).toBe(5);
    expect(CLASS_ROADS.length).toBe(CLASSES.length);
    expect(CLASS_RULES.length).toBe(CLASSES.length);
  });

  it('takes the difficulty from the slot and only the road from the road', () => {
    const harbour = stage(1, 2, 0, 2);
    const own = DIVISIONS[1];
    expect(harbour).toMatchObject({ env: 'harbour', prize: stage(1, 2).prize, patrol: stage(1, 2).patrol });
    expect(harbour.ramps).toBe(NEW_ROADS[0].ramps);
    expect(own.env).toBe('desert');
  });

  it('rides any road in a free race, with its slot’s numbers and no rule', () => {
    const w = new World({ seed: 3, div: 0, tier: 0, road: OLD_ROADS + 1 });
    expect(w.div.env).toBe('lot');
    expect(w.rain).toBeUndefined();
    expect(w.night).toBeUndefined();
    expect(w.hazards.every((h) => h.kind === 'cart')).toBe(true);
  });
});

describe('rain (class C)', () => {
  it('lays water on the road and nothing else: dry, it is the same race', () => {
    const wet = new World(at(1));
    expect(wet.rain).toBe(true);
    const puddles = wet.hazards.filter((h) => h.kind === 'puddle');
    expect(puddles.length).toBeGreaterThan(10);
    for (const h of puddles) expect(Math.abs(h.cx) + h.w / 2).toBeLessThanOrEqual(7);
    const none = new World(at(0));
    expect(none.rain).toBeUndefined();
    expect(none.hazards.some((h) => h.kind === 'puddle')).toBe(false);
  });

  /** The player alone in the first puddle at full pace, steering `steer`. */
  const wade = (steer: number, vehicle = 0) => {
    const w = new World(at(1, { vehicle, build: undefined }));
    run(w, 4 * TICK_HZ);
    const h = w.hazards.find((x) => x.kind === 'puddle')!;
    h.len = 200;
    h.w = 30;
    for (const r of w.riders) if (!r.isPlayer) r.z = r.pz = -500;
    w.cars.length = 0;
    const p = w.player;
    p.x = p.px = steer > 0 ? -5 : 5;
    p.z = p.pz = h.z + 1;
    p.speed = 28;
    w.events.length = 0;
    w.input.steer = steer;
    run(w, PUDDLE.hold + 6);
    return w.events.filter((e) => e.type === 'crash').map((e) => e.type === 'crash' && e.cause);
  };

  it('lets a rider go straight through, and drops one who swerves in it', () => {
    expect(wade(0)).toEqual([]);
    expect(wade(1)).toEqual(['puddle']);
  });

  it('replays to the same state', () => {
    const o = at(1, { length: 900 });
    const w = new World(o);
    const rec = new Recorder(o);
    while (!w.over) {
      botInput(w);
      rec.capture(w);
      w.step();
      w.events.length = 0;
    }
    const again = playReplay(rec.finish(w));
    expect(again.ok).toBe(true);
    expect(again.hash).toBe(hashState(w));
  });
});

describe('night (class B)', () => {
  it('sends a pair with bats before anyone leads, unseen till they pull out', () => {
    const w = new World(at(2));
    expect(w.night).toBe(true);
    expect(w.riders.filter((r) => !r.isPlayer && !r.thug && r.weapon === 'bat').length).toBeGreaterThanOrEqual(4);
    let first = 0;
    while (!first && w.time < 30) {
      w.step();
      for (const e of w.events)
        if (e.type === 'ambush') {
          first = w.time;
          expect(e.riders.length).toBe(2);
          for (const id of e.riders) expect([w.riders[id].weapon, w.riders[id].invT > 0]).toEqual(['bat', true]);
        }
      w.events.length = 0;
    }
    expect(first).toBeGreaterThanOrEqual(NIGHT.openAt);
    expect(first).toBeLessThan(NIGHT.openAt + 12);
    expect(w.riders.filter((r) => r.thug).every((r) => r.maxHp === NIGHT.hp)).toBe(true);
  });

  it('comes with the rain in Legend, and not in between', () => {
    const w = new World(at(6));
    expect([w.rain, w.night]).toEqual([true, true]);
    for (const cls of [3, 4, 5]) {
      const v = new World(at(cls));
      expect([v.rain, v.night]).toEqual([undefined, undefined]);
    }
  });
});
