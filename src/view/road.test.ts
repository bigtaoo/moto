import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { Bend, SHAPES } from '../sim/bend';
import { BANK_FADE, BANK_W, bankRoll, place, toWorld, useBend } from './road';
import { RaceCamera } from './raceCamera';
import type { Stage } from './stage';

// The bank's three signs -- the surface (bankLift through toWorld), what stands on it (place) and the camera's
// roll -- were each first checked by eye (3.3.99). These hold them to one another.

const LEN = 2400;
const road = new Bend(SHAPES.autumn, 77, LEN);

/** A z in a bend banked at least `least` one way (`sign`) or the other. */
function bankedZ(sign: 1 | -1, least = 0.05): number {
  for (let z = 200; z < LEN; z++) if (sign * road.bank(z) > least) return z;
  throw new Error('no such bend');
}

/** World height of an object's local point after place(). */
function heightOf(o: THREE.Object3D, local: THREE.Vector3): number {
  o.updateMatrixWorld(true);
  return o.localToWorld(local.clone()).y;
}

afterEach(() => useBend(Bend.STRAIGHT));

describe('the bank (3.3.99)', () => {
  it('tilts the surface toward the outside, and things placed on it sit on it, whichever way they face', () => {
    useBend(road);
    for (const sign of [1, -1] as const) {
      const z = bankedZ(sign);
      const ground = (x: number) => toWorld(x, 0, z, new THREE.Vector3()).y;
      // Bend.bank > 0: the high side is sim -x
      expect(sign * (ground(-3) - ground(3))).toBeGreaterThan(0.25);
      const o = new THREE.Object3D();
      for (const yaw of [0, 0.3, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        place(o, 0, 0, z, yaw);
        // the object's local ends, a metre out each way across and along it, land on the road's surface
        for (const local of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1)]) {
          o.updateMatrixWorld(true);
          const w = o.localToWorld(local.clone());
          // the sim point under it: world x = -(centre + sim x)
          const simX = -w.x - road.x(w.z);
          expect(heightOf(o, local), `yaw ${yaw}`).toBeCloseTo(toWorld(simX, 0, w.z, new THREE.Vector3()).y, 1);
        }
      }
    }
  });

  it('eases the lean off with the lift past the barriers instead of snapping upright', () => {
    useBend(road);
    const z = bankedZ(1);
    const full = bankRoll(0, z);
    expect(bankRoll(BANK_W, z)).toBeCloseTo(full, 9);
    expect(bankRoll(BANK_W + 0.01, z)).toBeCloseTo(full, 3);
    expect(bankRoll(-(BANK_W + BANK_FADE / 2), z)).toBeCloseTo(Math.atan(road.bank(z) / 2), 9);
    expect(bankRoll(BANK_W + BANK_FADE, z)).toBe(0);
  });

  it('rolls the camera the way the surface leans, and not out on level ground', () => {
    useBend(road);
    const z = bankedZ(1);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 600);
    const stage = { portrait: false, camera } as unknown as Stage;
    // how far the screen's right edge dips: lookAt alone keeps it level, so this is all roll
    const dip = (x: number) => {
      const cam = new RaceCamera(stage);
      for (let i = 0; i < 120; i++) cam.follow(x, z, 20, 1 / 60, 0);
      return -new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).y;
    };
    // the surface is high on world +x, the screen's left: the right edge dips with it, by ROLL of the bank
    expect(dip(0)).toBeCloseTo(Math.sin(0.6 * bankRoll(0, z)), 3);
    expect(dip(0)).toBeGreaterThan(0.02);
    expect(Math.abs(dip(BANK_W + BANK_FADE + 5))).toBeLessThan(1e-6);
  });
});
