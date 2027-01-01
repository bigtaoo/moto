import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Car } from '../sim/types';
import { blinking, CarLights } from './carLights';
import { toWorld } from './road';

const geo = new THREE.BoxGeometry(1.8, 0.4, 4);
geo.translate(0, 0.8, 0); // a body whose corners are at the lamps' height
const car = (o: Partial<Car>): Car =>
  ({ id: 1, x: 0, z: 100, pz: 100, speed: 12, cruise: 12, lane: 2, color: 0, brushed: false, ...o }) as Car;

function shown(c: Car): { x: number; z: number; hex: number }[] {
  const l = new CarLights(4);
  l.begin();
  l.car(c, geo, c.z, 10, 0);
  l.end();
  expect(l.mesh.visible).toBe(l.mesh.count > 0);
  const [m, col] = [new THREE.Matrix4(), new THREE.Color()];
  const mid = toWorld(c.x, 0, c.z, new THREE.Vector3());
  return Array.from({ length: l.mesh.count }, (_, i) => {
    l.mesh.getMatrixAt(i, m);
    l.mesh.getColorAt(i, col);
    // back in the sim's own x, and metres along the road from the car's middle
    return { x: mid.x - m.elements[12], z: m.elements[14] - mid.z, hex: col.getHex() };
  });
}

describe('the lights on the cars', () => {
  it('are not there at all while a car just drives', () => {
    expect(shown(car({}))).toEqual([]);
  });

  it('indicate on the side the car goes to, whichever way it is facing', () => {
    for (const speed of [12, -14])
      for (const turn of [-1, 1]) {
        const l = shown(car({ speed, turn, turnT: 1 }));
        expect(l).toHaveLength(2);
        for (const b of l) expect(Math.sign(b.x)).toBe(turn);
        expect(Math.sign(l[0].z)).toBe(-Math.sign(l[1].z)); // one at each end
      }
  });

  it('brake at the tail, in another colour', () => {
    const l = shown(car({ brake: true, turn: 1, turnT: 1 }));
    const [a, b, amber] = l;
    expect([a.hex, a.x < 0 !== b.x < 0]).toEqual([b.hex, true]);
    expect(a.hex).not.toBe(amber.hex);
    expect(a.z).toBeLessThan(-1.9);
  });

  it('blink at once when switched on, and under three times a second', () => {
    let flips = 0;
    let was = blinking(car({ turn: 1, turnT: 1 }), 0);
    expect(was).toBe(true);
    for (let t = 2; t <= 60; t++) {
      const now = blinking(car({ turn: 1, turnT: t }), t);
      if (now && !was) flips++;
      was = now;
    }
    expect(flips).toBeGreaterThanOrEqual(2);
    expect(flips).toBeLessThan(6);
  });
});
