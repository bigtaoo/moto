import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { RACE_LEN, ROAD_HALF } from '../sim/config';
import { DIVISIONS } from '../sim/ladder';
import { Prng } from '../sim/rng';
import { Road } from '../sim/road';
import { Bend, SHAPES } from './bend';
import { ENVS } from './env';
import { RULES, footing, keepOut, matrixOf, nearTrail, plan } from './landmarks';
import { useBend } from './road';
import { groundAt } from './track';

// The landmarks (S07, 3.3.102) are checked by eye in the zone shots; these hold the rules the eye can miss on
// one course and not another: nothing floats, nothing stands on the road or a trail, the same race lays out
// the same landmarks.

const ZONES = DIVISIONS.map((d, i) => ({ d, i })).filter(({ d }) => ENVS[d.env].marks.length > 0);

function course(div: number, seed: number) {
  const d = DIVISIONS[div];
  const road = new Road(RACE_LEN, d, new Prng(seed * 23 + 7));
  const bend = new Bend(SHAPES[d.env], seed, RACE_LEN);
  return { env: ENVS[d.env], road, bend };
}

afterEach(() => useBend(Bend.STRAIGHT));

describe('landmarks (3.3.102)', () => {
  it('are in the meadow and the desert, and nowhere else yet', () => {
    expect(ZONES.map(({ d }) => d.env).sort()).toEqual(['desert', 'meadow']);
  });

  it('keep off the road, the trails and the arches, and the big ones stand 30 m out', () => {
    for (const { i } of ZONES)
      for (let seed = 1; seed <= 25; seed++) {
        const { env, road } = course(i, seed);
        const spots = plan(env, seed, RACE_LEN, road, 5);
        expect(spots.length).toBeGreaterThan(20);
        for (const s of spots) {
          expect(Math.abs(s.x) - s.r).toBeGreaterThanOrEqual(RULES[s.kind].small ? ROAD_HALF + 6 : 30);
          expect(nearTrail(road, RACE_LEN, s.x, s.z, s.r)).toBe(false);
        }
        let crowded = 0;
        for (const a of spots)
          for (const b of spots) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) <= a.r + b.r) crowded++;
        expect(crowded).toBe(0);
      }
  });

  it('stand on the drawn ground in a bent, banked course: no corner floats, none is buried deep', () => {
    const o = new THREE.Object3D();
    for (const { i } of ZONES)
      for (let seed = 1; seed <= 12; seed++) {
        const { env, road, bend } = course(i, seed);
        useBend(bend);
        for (const s of plan(env, seed, RACE_LEN, road, 5)) {
          const at = new THREE.Vector3().setFromMatrixPosition(matrixOf(s, o));
          if (RULES[s.kind].upright) {
            // the model's own y = 0 is at or under the ground all over its footprint
            const r = Math.max(s.r, 0.5);
            for (const dx of [-r, 0, r])
              for (const dz of [-r, 0, r]) expect(at.y).toBeLessThan(groundAt(s.x + dx, s.z + dz));
            expect(footing(s) - at.y).toBeLessThan(0.5);
          } else {
            // laid on the ground: its own y = 0 plane, untilted by its yaw and unscaled, is at or under the
            // ground all over its footprint (sim +x is world -x), and nowhere far under it
            const m = matrixOf(s, o)
              .multiply(new THREE.Matrix4().makeScale(1 / s.s, 1 / s.s, 1 / s.s))
              .multiply(new THREE.Matrix4().makeRotationY(-s.yaw));
            let deepest = 0;
            for (const u of [-1, -0.5, 0, 0.5, 1])
              for (const v of [-1, -0.5, 0, 0.5, 1]) {
                const p = new THREE.Vector3(-u * s.r, 0, v * s.r).applyMatrix4(m);
                const g = groundAt(s.x + u * s.r, s.z + v * s.r);
                expect(p.y).toBeLessThan(g + 0.02);
                deepest = Math.max(deepest, g - p.y);
              }
            expect(deepest).toBeLessThan(0.5);
          }
        }
      }
  });

  it('lay out the same for the same race, and the trees keep out of the big ones', () => {
    for (const { i } of ZONES) {
      const { env, road } = course(i, 9);
      const a = plan(env, 9, RACE_LEN, road, 3);
      expect(plan(env, 9, RACE_LEN, road, 3)).toEqual(a);
      expect(plan(env, 10, RACE_LEN, road, 3)).not.toEqual(a);
      const out = keepOut(a);
      for (const s of a) if (s.kind !== 'cactus') expect(out(s.x, s.z)).toBe(true);
      expect(out(0, 500)).toBe(false);
    }
  });

  it('read the ground past its outer columns as its edge, on either side', () => {
    const { bend } = course(ZONES[0].i, 3);
    useBend(bend);
    for (const z of [200, 900, 1700]) {
      expect(groundAt(160, z)).toBeGreaterThan(groundAt(70, z));
      expect(groundAt(175, z)).toBeCloseTo(groundAt(160, z), 6);
      expect(groundAt(-175, z)).toBeCloseTo(groundAt(-160, z), 6);
    }
  });

  it('thin the small ones on the cheapest tier', () => {
    for (const { i } of ZONES) {
      const { env, road } = course(i, 4);
      const small = (t: number) => plan(env, 4, RACE_LEN, road, t).filter((s) => RULES[s.kind].small).length;
      expect(small(0)).toBeLessThan(small(5) * 0.7);
    }
  });
});
