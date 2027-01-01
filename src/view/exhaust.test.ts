import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as L from '../sim/ladder';
import { World } from '../sim/world';
import { Exhaust, FLAMES, flameLen, flameOf } from './exhaust';
import { RiderView } from './rider';

const rider = (vehicle = 0) => {
  const r = new RiderView(0xffffff, 0xff0000, vehicle);
  r.root.position.set(3, 0, -7);
  return r;
};

describe('the flame says how fast a ride can go (§3.3.282)', () => {
  it('burns by the top speed and nothing else: faster is never a lower step or a shorter flame', () => {
    for (let i = 0; i < FLAMES.length; i++) {
      expect(flameOf(FLAMES[i].from)).toBe(i);
      if (i) expect(flameOf(FLAMES[i].from - 0.01)).toBe(i - 1);
    }
    for (let v = 20; v < 70; v += 0.5) {
      expect(flameOf(v + 0.5)).toBeGreaterThanOrEqual(flameOf(v));
      expect(flameLen(v + 0.5)).toBeGreaterThanOrEqual(flameLen(v));
    }
    expect(new Set(FLAMES.map((f) => f.color)).size).toBe(FLAMES.length);
  });

  it('shows a new scooter and a finished one several steps apart, and a rung’s field within a step or two', () => {
    const top = (tier: number, div: number) => {
      const g = L.careerGear(div, tier);
      const w = new World({ seed: 1, div, tier, vehicle: g.vehicle, upgrades: g.up });
      const field = w.riders.filter((r) => !r.isPlayer && !r.thug && !r.boss).map((r) => flameOf(r.top));
      return { me: flameOf(w.player.top), lo: Math.min(...field), hi: Math.max(...field) };
    };
    const first = top(0, 0);
    const last = top(L.TIERS.length - 1, L.DIVISIONS.length - 1);
    expect(last.me - first.me).toBeGreaterThanOrEqual(4);
    for (const s of [first, last]) {
      expect(s.hi - s.lo).toBeLessThanOrEqual(2);
      expect(s.me).toBeGreaterThanOrEqual(s.hi); // the rung's own gear is the quickest ride on it
    }
  });

  it('draws them all with one mesh, each at its ride’s tail, and none for a rider who is hidden', () => {
    const fx = new Exhaust(10);
    const rides = L.VEHICLES.map((_, i) => rider(i));
    rides[1].root.visible = false;
    fx.begin(0.016);
    rides.forEach((r, i) => i < 10 && fx.add(r, 40, 40, i));
    fx.end();
    expect(fx.mesh.count).toBe(9);
    const m = new THREE.Matrix4();
    const at = new THREE.Vector3();
    for (let i = 0; i < fx.mesh.count; i++) {
      fx.mesh.getMatrixAt(i, m);
      at.setFromMatrixPosition(m);
      expect(at.x).toBeCloseTo(3);
      expect(at.y).toBeGreaterThan(0.2);
      expect(at.y).toBeLessThan(0.8);
      expect(at.z + 7).toBeLessThan(-0.2);
      expect(at.z + 7).toBeGreaterThan(-2.2);
    }
  });

  it('gets out of the way with a rider drawn see-through', () => {
    const len = (ghost: number) => {
      const fx = new Exhaust(1);
      const r = rider();
      r.ghost(ghost);
      fx.begin(0);
      fx.add(r, 45, 45, 0);
      const m = new THREE.Matrix4();
      fx.mesh.getMatrixAt(0, m);
      return new THREE.Vector3().setFromMatrixScale(m).z;
    };
    expect(len(1)).toBeLessThan(len(0) * 0.7);
  });
});
