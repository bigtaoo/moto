import { describe, expect, it } from 'vitest';
import type { World } from '../sim/world';
import { TICK_HZ } from '../sim/config';
import { Skids } from './skids';

type R = {
  x: number;
  z: number;
  px: number;
  pz: number;
  speed: number;
  braking: boolean;
  state: 'ride' | 'down' | 'away';
  bikeX: number;
  bikeZ: number;
  bikeV: number;
  airT: number;
};

const rider = (o: Partial<R> = {}): R => ({
  x: 0,
  z: 100,
  px: 0,
  pz: 100,
  speed: 30,
  braking: false,
  state: 'ride',
  bikeX: 0,
  bikeZ: 0,
  bikeV: 0,
  airT: 0,
  ...o,
});

const world = (...rs: R[]) => ({ road: { ramps: [] }, riders: rs, player: rs[0] }) as unknown as World;

/** Moves the rider one sim tick at (vx, vz) m/s and lets the marks see it. */
function tick(s: Skids, w: World, r: R, vx: number, vz: number): void {
  r.px = r.x;
  r.pz = r.z;
  r.x += vx / TICK_HZ;
  r.z += vz / TICK_HZ;
  s.update(w, 1 / TICK_HZ);
}

/** The colour multiplier a strip puts on the road (1 = no change). */
function shade(s: Skids, i: number): number {
  const a = s.mesh.instanceColor!.array;
  return a[i * 3];
}

describe('Skids (3.3.104)', () => {
  it('leaves no mark on a straight run at full speed', () => {
    const s = new Skids(3);
    const r = rider();
    const w = world(r);
    for (let t = 0; t < 90; t++) tick(s, w, r, 0, 32);
    expect(s.used).toBe(0);
  });

  it('leaves a skid on a hard swerve, and a long one stops once the tyre bites', () => {
    const s = new Skids(3);
    const r = rider();
    const w = world(r);
    for (let t = 0; t < 15; t++) tick(s, w, r, 7, 30);
    const first = s.used;
    expect(first).toBeGreaterThan(5);
    expect([...s.kind.slice(0, first)].every((k) => k === 1)).toBe(true);
    for (let t = 0; t < 150; t++) tick(s, w, r, t % 30 < 15 ? 7 : -7, 30);
    // 22 m of mark, laid in steps of at least 0.8 m, and nothing more while the swerving goes on
    expect(s.used).toBeLessThanOrEqual(Math.ceil(22 / 0.8) + 1);
    const before = s.used;
    for (let t = 0; t < 10; t++) tick(s, w, r, 0, 30); // eases off
    for (let t = 0; t < 15; t++) tick(s, w, r, 7, 30);
    expect(s.used).toBeGreaterThan(before);
  });

  it('leaves no mark in the air', () => {
    const s = new Skids(3);
    const r = rider({ airT: 0.5 });
    const w = world(r);
    for (let t = 0; t < 30; t++) tick(s, w, r, 8, 30);
    expect(s.used).toBe(0);
  });

  it('scrapes where a thrown scooter slides, and keeps no more strips than the tier allows', () => {
    const s = new Skids(1);
    const r = rider({ state: 'down', bikeV: 12, bikeZ: 100 });
    const w = world(r);
    for (let t = 0; t < 600; t++) {
      r.bikeZ += 12 / TICK_HZ;
      s.update(w, 1 / TICK_HZ);
    }
    expect(s.used).toBe(48);
    expect(s.mesh.count).toBe(48);
    expect([...s.kind].filter((k) => k === 2).length).toBeGreaterThan(0);
  });

  it('fades a mark out, even across one long frame', () => {
    const s = new Skids(3);
    const r = rider({ state: 'down', bikeV: 12, bikeZ: 100 });
    const w = world(r);
    for (let t = 0; t < 10; t++) {
      r.bikeZ += 12 / TICK_HZ;
      s.update(w, 1 / TICK_HZ);
    }
    expect(s.used).toBeGreaterThan(0);
    expect(shade(s, 0)).toBeLessThan(0.5);
    r.bikeV = 0;
    s.update(w, 30); // a tab that was in the background
    for (let i = 0; i < s.used; i++) {
      expect(shade(s, i)).toBeCloseTo(1, 5);
      expect(s.kind[i]).toBe(0);
    }
    s.reset();
    expect(s.used).toBe(0);
    expect(s.mesh.count).toBe(0);
  });

  it('leaves nothing for a rider out of sight of the player (3.3.104 review)', () => {
    const s = new Skids(3);
    const me = rider();
    const far = rider({ x: 0, z: 400, px: 0, pz: 400 });
    const w = world(me, far);
    for (let t = 0; t < 15; t++) {
      far.px = far.x;
      far.pz = far.z;
      far.x += 7 / TICK_HZ;
      far.z += 30 / TICK_HZ;
      tick(s, w, me, 0, 30);
    }
    expect(s.used).toBe(0);
  });

  it('starts a scrape where the scooter is, not from the skid it was laying', () => {
    const s = new Skids(3);
    const r = rider();
    const w = world(r);
    for (let t = 0; t < 15; t++) tick(s, w, r, 7, 30);
    const skids = s.used;
    // thrown: the scooter is 1.5 m to the side of where the tyre was
    Object.assign(r, { state: 'down', bikeX: r.x + 1.5, bikeZ: r.z, bikeV: 12 });
    s.update(w, 1 / TICK_HZ);
    expect(s.used).toBe(skids);
    for (let t = 0; t < 10; t++) {
      r.bikeZ += 12 / TICK_HZ;
      s.update(w, 1 / TICK_HZ);
    }
    expect(s.used).toBeGreaterThan(skids);
    expect(s.kind[skids]).toBe(2);
  });

  it('follows the quality tier as it moves mid-race', () => {
    const s = new Skids(2);
    const r = rider({ state: 'down', bikeV: 12, bikeZ: 100 });
    const w = world(r);
    const slide = (n: number) => {
      for (let t = 0; t < n; t++) {
        r.bikeZ += 12 / TICK_HZ;
        s.update(w, 1 / TICK_HZ);
      }
    };
    slide(300);
    expect(s.used).toBe(96);
    s.setTier(1);
    expect(s.used).toBe(48);
    expect(s.mesh.count).toBe(48);
    s.setTier(0);
    expect(s.mesh.visible).toBe(false);
    slide(30);
    expect(s.used).toBe(0);
    s.setTier(2);
    expect(s.mesh.visible).toBe(true);
    slide(300);
    expect(s.used).toBe(96);
    expect(new Skids(0).mesh.visible).toBe(false);
  });
});
