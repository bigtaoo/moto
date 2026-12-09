import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ENVS } from './env';
import { KINDS, MAX, WeatherPool } from './weather';

// The weather (S07, 3.3.103): a capped pool, thinner on the cheap tiers, none in the meadow, and every particle
// in a box by the camera wherever the camera has gone.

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

  it('keeps every particle by the camera, however far it has gone and however late it is', () => {
    let now = 0;
    const pool = new WeatherPool(() => now);
    const cam = new THREE.PerspectiveCamera();
    for (const name of ['desert', 'autumn', 'snow', 'dusk'] as const) {
      const env = ENVS[name];
      const k = KINDS[env.weather!];
      for (const [z, t] of [
        [0, 0],
        [-1800, 95],
        [-4200, 3600],
      ]) {
        cam.position.set(3, 2, z);
        cam.lookAt(3, 2, z - 10);
        now = t;
        pool.follow(cam, env, 5);
        expect(pool.mesh.count).toBe(WeatherPool.count(env, 5));
        const m = new THREE.Matrix4();
        const p = new THREE.Vector3();
        for (let i = 0; i < pool.mesh.count; i++) {
          pool.mesh.getMatrixAt(i, m);
          p.setFromMatrixPosition(m);
          expect(Math.abs(p.x - 3)).toBeLessThanOrEqual(k.box[0]);
          expect(Math.abs(p.z - z)).toBeLessThanOrEqual(k.box[2]);
        }
      }
    }
    pool.follow(cam, ENVS.meadow, 5);
    expect(pool.mesh.visible).toBe(false);
  });
});
