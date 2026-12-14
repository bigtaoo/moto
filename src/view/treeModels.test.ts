import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ENVS } from './env';
import { TIMES, lit } from './daytime';
import { DOWN, PARK, TREE_CY, TREE_R, groveGeo } from './treeModels';

// The trees (T09 3.3.128): two shapes a zone in one geometry, the second parked PARK above the first. These hold
// what the zone shots can't show: each shape stands where a tree stands once its matrix has put it there, the
// parked one is out past any far plane, and the leaves are the only part the instance colour tints.

describe('tree shapes (3.3.128)', () => {
  it('give every zone two different shapes', () => {
    for (const env of Object.values(ENVS)) expect(env.grove[0]).not.toBe(env.grove[1]);
    expect(new Set(Object.values(ENVS).flatMap((e) => e.grove)).size).toBe(10);
  });

  it('keep each shape inside the tree sphere, the second PARK up, and only leaves painted', () => {
    for (const env of Object.values(ENVS)) {
      const g = groveGeo(env);
      const pos = g.attributes.position;
      const paint = g.attributes.paint;
      const centre = new THREE.Vector3(0, TREE_CY, 0);
      const p = new THREE.Vector3();
      let first = 0;
      let second = 0;
      let painted = 0;
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i);
        if (p.y > PARK / 2) {
          second++;
          p.applyMatrix4(DOWN);
        } else first++;
        expect(p.y).toBeGreaterThanOrEqual(-0.1); // a leaning trunk dips into the ground
        expect(p.distanceTo(centre)).toBeLessThanOrEqual(TREE_R);
        painted += paint.getX(i);
      }
      expect(first).toBeGreaterThan(0);
      expect(second).toBeGreaterThan(0);
      // the trunk is not tinted, the leaves are
      expect(painted).toBeGreaterThan(0);
      expect(painted).toBeLessThan(pos.count);
      // a few hundred vertices for both: no outlines, low solids
      expect(pos.count).toBeLessThan(1200);
      expect(g.boundingSphere!.radius).toBe(TREE_R);
      g.dispose();
    }
  });

  it('darken the pale parts (birch bark, snow on the pines) with the night', () => {
    const shade = (env: ReturnType<typeof lit>) => {
      const g = groveGeo(env);
      const c = g.attributes.color;
      let hi = 0;
      for (let i = 0; i < c.count; i++) if (g.attributes.paint.getX(i) === 0) hi = Math.max(hi, c.getX(i));
      g.dispose();
      return hi;
    };
    for (const zone of ['autumn', 'snow'] as const) {
      const night = TIMES[zone].includes('night') ? 'night' : 'dusk';
      expect(shade(lit(zone, night))).toBeLessThan(shade(ENVS[zone]));
    }
  });
});
