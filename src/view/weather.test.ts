import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ENVS } from './env';
import { FADE, KINDS, MAX, TIER_SHARE, WeatherPool } from './weather';
import { TIMES, lit } from './daytime';

// The weather (S07, 3.3.103): a capped pool, thinner on the cheap tiers, none in the meadow, and every particle
// in a box by the camera wherever the camera has gone, shrunk to nothing at the box's faces so none pops up.

describe('weather (3.3.103)', () => {
  it('stays under the cap on every tier, thinner on the cheap ones, none in the meadow', () => {
    for (const env of Object.values(ENVS))
      for (let t = 0; t <= 5; t++) {
        const n = WeatherPool.count(env, t);
        expect(n).toBeLessThanOrEqual(MAX);
        if (!env.weather) expect(n).toBe(0);
        else if (t > 0) expect(n).toBeGreaterThanOrEqual(WeatherPool.count(env, t - 1));
      }
    expect(WeatherPool.count(ENVS.meadow, 5)).toBe(0);
    expect(WeatherPool.count(ENVS.snow, 0)).toBeLessThan(WeatherPool.count(ENVS.snow, 5));
  });

  it('keeps every particle in the box ahead of the camera, however far it has gone and however late it is', () => {
    const pool = new WeatherPool();
    const cam = new THREE.PerspectiveCamera();
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    for (const name of ['desert', 'autumn', 'snow', 'dusk'] as const) {
      const env = ENVS[name];
      const k = KINDS[env.weather!]!;
      const [bw, bh, bd] = k.box;
      const fade = k.fade ?? [FADE, FADE, FADE];
      for (const [z, t] of [
        [0, 0],
        [-1800, 95],
        [-4200, 3600],
      ]) {
        // looking down -z: the box is bd * 0.3 ahead of the camera, `lift` above it
        cam.position.set(3, 2, z);
        cam.lookAt(3, 2, z - 10);
        cam.updateMatrixWorld();
        pool.follow(cam, env, 5, t);
        expect(pool.mesh.count).toBe(WeatherPool.count(env, 5));
        const lo = [3 - bw / 2, 2 + k.lift - bh / 2, z - bd * 0.3 - bd / 2];
        const size = [bw, bh, bd];
        let full = 0;
        for (let i = 0; i < pool.mesh.count; i++) {
          pool.mesh.getMatrixAt(i, m);
          m.decompose(p, q, sc);
          const at = [p.x, p.y, p.z];
          let inside = Infinity;
          for (let a = 0; a < 3; a++) {
            const u = at[a] - lo[a];
            expect(u).toBeGreaterThanOrEqual(-1e-6);
            expect(u).toBeLessThanOrEqual(size[a] + 1e-6);
            inside = Math.min(inside, Math.min(u, size[a] - u) / (size[a] * fade[a]));
          }
          // at a face a particle is nothing, so one folded across the box isn't seen to jump
          if (inside < 0.02) expect(sc.x).toBeLessThan(k.size[1] * 0.05);
          if (sc.x > k.size[0] * 0.99) full++;
        }
        // and most are drawn at their full size
        expect(full).toBeGreaterThan(pool.mesh.count * 0.25);
      }
    }
    pool.follow(cam, ENVS.meadow, 5, 0);
    expect(pool.mesh.visible).toBe(false);
  });
});

// T09 (3.3.128): the meadow's own weather by time of day, fireflies at night, and the top tiers' bigger share.
describe('weather by time of day (3.3.128)', () => {
  it('gives the meadow fluff by day and fireflies from dusk, and the coast fireflies at night', () => {
    for (const time of TIMES.meadow)
      expect(lit('meadow', time).weather).toBe(time === 'dusk' || time === 'night' ? 'fireflies' : 'fluff');
    for (const time of TIMES.dusk) expect(lit('dusk', time).weather).toBe(time === 'night' ? 'fireflies' : 'gulls');
    for (const zone of ['desert', 'autumn', 'snow'] as const)
      for (const time of TIMES[zone]) expect(lit(zone, time).weather).toBe(ENVS[zone].weather);
  });

  it('keeps the tiers up to the A16 as they were and doubles the top one, under the pool', () => {
    expect(TIER_SHARE.slice(0, 4)).toEqual([0.4, 0.55, 0.7, 0.85]);
    expect(WeatherPool.count(ENVS.snow, 3)).toBe(136);
    expect(WeatherPool.count(ENVS.snow, 5)).toBe(MAX);
    expect(WeatherPool.count(lit('meadow', 'night'), 5)).toBe(KINDS.fireflies.n * 2);
  });

  it('blinks a firefly out for most of its beat', () => {
    const pool = new WeatherPool();
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(0, 3, 0);
    cam.lookAt(0, 3, 10);
    cam.updateMatrixWorld();
    const env = lit('meadow', 'night');
    const m = new THREE.Matrix4();
    const sc = new THREE.Vector3();
    let dark = 0;
    let lit_ = 0;
    for (const t of [1, 2.5, 4, 7]) {
      pool.follow(cam, env, 3, t);
      for (let i = 0; i < pool.mesh.count; i++) {
        pool.mesh.getMatrixAt(i, m);
        sc.setFromMatrixScale(m);
        if (sc.x < 1e-6) dark++;
        else lit_++;
      }
    }
    expect(dark).toBeGreaterThan(lit_);
    expect(lit_).toBeGreaterThan(0);
  });
});
