// G17: the licence classes' six rides. Each knack does its one thing, and only for the ride that has it; a race
// on one of them has a golden hash of its own.
import './classParts'; // the class rules, which come with the lab (classSlot.ts)
import { describe, expect, it } from 'vitest';
import { botInput } from './bot';
import { PLAIN } from './build';
import { TICK_HZ } from './config';
import { hashState } from './hash';
import { SEASON_RIDES, VEHICLES } from './ladder';
import { playReplay, Recorder } from './replay';
import { bagTakes, bounceOver, bump, launch, RIDE } from './rideKnacks';
import { CLASS_PRICE } from './classes';
import { NEW_RIDES } from './rides';
import { World } from './world';

const at = (perk: string): number => VEHICLES.findIndex((v) => v.perk === perk);
/** A race on `perk`'s ride, a second in, with `more` in the build. */
function on(perk: string, more = 1000): World {
  const build = more === 1000 ? undefined : { ...PLAIN, knack: { ...PLAIN.knack, [perk]: more } };
  const w = new World({ seed: 5, vehicle: at(perk), build });
  for (let i = 0; i < 5 * TICK_HZ; i++) w.step();
  w.events.length = 0;
  return w;
}

// hash after 60 s of a class C bot race on each ride, at SIM_VERSION 56
const GOLDEN: Record<string, string> = {
  mow: 'd1414704',
  bags: 'dadefd84',
  drip: '9a680251',
  bumper: '3bff232c',
  bounce: '5c00f326',
  launch: 'cdf76a1e',
};

describe('the classes’ rides', () => {
  it('come after the career’s, as fast as the bathtub, and cost by their class', () => {
    expect(VEHICLES).toHaveLength(SEASON_RIDES + 6);
    for (const v of NEW_RIDES) {
      expect(Math.abs(v.top - VEHICLES[SEASON_RIDES - 1].top)).toBeLessThanOrEqual(0.5);
      expect(v.price / 30_000).toBeCloseTo(CLASS_PRICE[v.cls ?? 0], 5);
    }
    expect(new Set(VEHICLES.map((v) => v.perk)).size).toBe(VEHICLES.length);
  });

  it.each(NEW_RIDES.map((v) => v.perk))('%s: runs the same race every time, and replays to it', (perk) => {
    const opts = { seed: 9, vehicle: at(perk), cls: 1, div: 1, build: PLAIN };
    const w = new World(opts);
    const rec = new Recorder(opts);
    while (!w.over && w.tick < 60 * TICK_HZ) {
      botInput(w, 1, true);
      rec.capture(w);
      w.step();
      w.events.length = 0;
    }
    expect(hashState(w)).toBe(GOLDEN[perk]);
    expect(playReplay(rec.finish(w)).hash).toBe(GOLDEN[perk]);
  });

  it('leaves no trace on a career ride', () => {
    const w = new World({ seed: 5, vehicle: 5 });
    for (let i = 0; i < 300; i++) w.step();
    expect(w.riders.every((r) => !('own' in r) || r.own === undefined)).toBe(true);
  });
});

describe('mow', () => {
  it('slows a rival on the tail, not one beside or ahead', () => {
    const run = (dz: number, dx: number, perk: string): number => {
      const w = on(perk);
      const [p, o] = [w.player, w.riders.find((r) => !r.isPlayer) as World['player']];
      p.speed = o.speed = 25;
      p.airT = o.airT = 0;
      o.state = 'ride';
      let lost = 0;
      for (let i = 0; i < 10; i++) {
        o.x = p.x + dx;
        o.z = p.z - dz;
        const was = o.speed;
        w.step();
        lost += was - o.speed;
      }
      return lost;
    };
    expect(run(4, 0, 'mow')).toBeGreaterThan(run(4, 0, 'heavy') + 1.5);
    expect(run(-4, 0, 'mow')).toBeCloseTo(run(-4, 0, 'heavy'), 0);
    expect(run(4, 3, 'mow')).toBeCloseTo(run(4, 3, 'heavy'), 0);
  });
});

describe('bags', () => {
  it('takes three blows, leaving a suitcase behind for each, and then no more', () => {
    const w = on('bags');
    const p = w.player;
    for (const left of [2, 1, 0]) {
      expect(bagTakes(w, p)).toBe(true);
      expect(w.events[w.events.length - 1]).toMatchObject({ type: 'bag', rider: p.id, left });
    }
    expect(bagTakes(w, p)).toBe(false);
    expect(w.slicks.filter((s) => s.bag)).toHaveLength(3);
    for (const s of w.slicks) expect(s.z).toBeLessThan(p.z);
    expect(bagTakes(w, w.riders.find((r) => !r.isPlayer) as World['player'])).toBe(false);
  });

  it('is four with the third star', () => expect(on('bags', 1334).player.own?.bags).toBe(4));

  it('trips a rival, never the one who dropped it', () => {
    const w = on('bags');
    const [p, o] = [w.player, w.riders.find((r) => !r.isPlayer) as World['player']];
    w.slicks.push({ id: w.nextId++, x: p.x, z: p.z + 2, by: p.id, t: 300, bag: true });
    for (let i = 0; i < 8; i++) w.step();
    expect(p.state).toBe('ride');
    for (const r of w.riders) if (r !== o && !r.isPlayer) r.z -= 200;
    Object.assign(o, { x: p.x, z: p.z + 40, vx: 0, airT: 0, invT: 0, state: 'ride' });
    w.slicks.length = 0;
    w.slicks.push({ id: w.nextId++, x: o.x, z: o.z + 3, by: p.id, t: 300, bag: true });
    w.events.length = 0;
    for (let i = 0; i < 12 && o.state === 'ride'; i++) w.step();
    expect(o.state).not.toBe('ride');
    expect(w.events.find((e) => e.type === 'crash')).toMatchObject({ rider: o.id, cause: 'bag' });
  });
});

describe('drip', () => {
  it('gives a hit point back while riding, and stops at full', () => {
    const w = on('drip');
    const p = w.player;
    p.hp = p.maxHp - 1;
    let drips = 0;
    for (let i = 0; i < RIDE.drip.every * 2 + 5; i++) {
      Object.assign(p, { invT: 5, state: 'ride' });
      w.step();
      drips += w.events.filter((e) => e.type === 'drip').length;
      w.events.length = 0;
    }
    expect(drips).toBeGreaterThanOrEqual(1);
    expect(p.hp).toBeLessThanOrEqual(p.maxHp);
  });
});

describe('bumper', () => {
  it('throws off whoever touches it, as a shove of the player’s, and then waits', () => {
    const w = on('bumper');
    const [p, o] = [w.player, w.riders.find((r) => !r.isPlayer) as World['player']];
    if (p.own) p.own.wait = 0;
    o.vx = 0;
    bump(w, p, o, 1);
    expect(o.vx).toBe(RIDE.bumper.push);
    expect([o.hitBy, o.shoveT > 0]).toEqual([p.id, true]);
    o.vx = 0;
    bump(w, o, p, -1);
    expect(o.vx).toBe(0);
    if (p.own) p.own.wait = 0;
    bump(w, o, p, -1);
    expect(o.vx).toBe(RIDE.bumper.push);
  });
});

describe('bounce', () => {
  it('goes over one car, then has to pump up', () => {
    const w = on('bounce');
    const p = w.player;
    p.speed = 25;
    expect(bounceOver(w, p, 12)).toBe(true);
    expect(p.airT).toBeGreaterThan(0);
    expect(p.invT).toBeGreaterThan(p.airT);
    expect(bounceOver(w, p, 12)).toBe(false);
    const other = on('heavy');
    expect(bounceOver(other, other.player, 12)).toBe(false);
  });
});

describe('launch', () => {
  it('pulls harder below 85% of top speed, for the player alone', () => {
    const w = on('launch');
    const p = w.player;
    p.speed = p.top * 0.5;
    expect(launch(w, p)).toBe(RIDE.launch.times);
    p.speed = p.top * 0.9;
    expect(launch(w, p)).toBe(1);
    const o = w.riders.find((r) => !r.isPlayer) as World['player'];
    o.speed = 1;
    expect(launch(w, o)).toBe(1);
  });
});
