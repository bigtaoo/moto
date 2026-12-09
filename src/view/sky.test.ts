import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ENVS } from './env';
import { Sky, build } from './sky';

// The sky (S07, 3.3.102) is checked by eye in the zone shots; this holds what the eye can't see: a quality
// tier change keeps the zone's geometry and shows the clouds a sky built for that tier would have.

const positions = (g: THREE.BufferGeometry) => (g.getAttribute('position') as THREE.BufferAttribute).array;

describe('sky (3.3.102)', () => {
  it('changes tier by folding clouds away, not by building the sky again', () => {
    const env = ENVS.autumn;
    const sky = new Sky();
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 300);
    sky.follow(cam, env, 5);
    const geo = sky.mesh.geometry;
    const top = Array.from(positions(geo));
    sky.follow(cam, env, 0);
    expect(sky.mesh.geometry).toBe(geo);

    const full = build(env, Math.round(14 * env.clouds));
    const few = build(env, Math.round(4 * env.clouds));
    const [from, end] = [full.clouds[0] * 3, full.clouds[full.clouds.length - 1] * 3];
    const keep = few.clouds[few.clouds.length - 1] * 3;
    const now = positions(geo);
    // the dome and the sun, and the skyline after the clouds, untouched
    expect(Array.from(now.slice(0, from))).toEqual(top.slice(0, from));
    expect(Array.from(now.slice(end))).toEqual(top.slice(end));
    // the clouds a tier-0 sky has, as it has them; the rest folded to nothing
    expect(Array.from(now.slice(from, keep))).toEqual(Array.from(positions(few.geo).slice(from, keep)));
    expect(now.slice(keep, end).every((v) => v === 0)).toBe(true);

    sky.follow(cam, env, 5);
    expect(Array.from(positions(geo))).toEqual(top);
  });

  it('is built again for a new zone, and stands round the camera inside its far plane', () => {
    const sky = new Sky();
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 300);
    cam.position.set(4, 5, 6);
    sky.follow(cam, ENVS.meadow, 3);
    const geo = sky.mesh.geometry;
    sky.follow(cam, ENVS.dusk, 3);
    expect(sky.mesh.geometry).not.toBe(geo);
    expect(sky.mesh.position.toArray()).toEqual([4, 5, 6]);
    expect(sky.mesh.scale.x).toBeCloseTo(270, 6);
  });
});
