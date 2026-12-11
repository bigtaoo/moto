// The shape of the road: the bends and hills every piece of the course is placed against, and the ramp
// surfaces that sit on it. No three.js scene -- split out of track.ts in 3.3.34, which had grown to nine lines
// under the 500-line cap. The bends themselves come from the course's Bend (bend.ts, 3.3.99); everything that
// puts a sim point on the screen goes through toWorld here, so there is one formula.

import * as THREE from 'three';
import type { Ramp } from '../sim/road';
import { ROAD_HALF } from '../sim/config';
import { Bend } from '../sim/bend';

let bend: Bend = Bend.STRAIGHT;
/** The course the last Track built: the launch mode builds its own road and puts this one back after. */
export const currentBend = (): Bend => bend;
export const useBend = (b: Bend): void => {
  bend = b;
};

/** Sideways offset of the road centre at distance z. */
export function centreX(z: number): number {
  return bend.x(z);
}

/** Road height at distance z. */
export function heightAt(z: number): number {
  return bend.y(z);
}

/** The banked part of the road reaches this far out (past the barriers), m; the bank fades out over FADE more. */
export const BANK_W = ROAD_HALF + 2;
export const BANK_FADE = 20;

/** How much of the bank reaches sim x: all of it on the road, none past the fade. */
function bankShare(x: number): number {
  const ax = Math.abs(x);
  if (ax <= BANK_W) return 1;
  if (ax >= BANK_W + BANK_FADE) return 0;
  return 1 - (ax - BANK_W) / BANK_FADE;
}

/**
 * Height the bank adds at sim x: a plane tilted across the road and the barriers, easing back to level over
 * the next BANK_FADE m, so the trees and the far ground stay where they were.
 */
export function bankLift(x: number, z: number): number {
  const b = bend.bank(z);
  if (b === 0) return 0;
  return Math.abs(x) <= BANK_W ? -x * b : -Math.sign(x) * BANK_W * b * bankShare(x);
}

/**
 * The lean, about the road's own axis, of something standing at sim x: the bank's on the road, easing to
 * upright across the fade with the lift, so a rider crossing onto a trail does not snap upright. Positive lifts
 * world +x (sim -x), the high side where Bend.bank > 0.
 */
export function bankRoll(x: number, z: number): number {
  const b = bend.bank(z);
  return b === 0 ? 0 : Math.atan(b * bankShare(x));
}

/** Sim (x across, y up, z along) to world. Sim +x is the screen's right when looking down the road (+z). */
export function toWorld(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(-(centreX(z) + x), heightAt(z) + bankLift(x, z) + y, z);
}

/**
 * The same point as plain numbers, for a caller with no THREE vector to hand (the debug handle, so a
 * capture tool can stand a camera at a spot given in sim coordinates).
 */
export function worldAt(x: number, y: number, z: number): { x: number; y: number; z: number } {
  return { x: -(centreX(z) + x), y: heightAt(z) + bankLift(x, z) + y, z };
}

/** Heading (rotation about y) and pitch of the road at z. */
export function yawAt(z: number): number {
  return Math.atan(-(centreX(z + 1) - centreX(z - 1)) / 2);
}
export function pitchAt(z: number): number {
  return Math.atan((heightAt(z + 1) - heightAt(z - 1)) / 2);
}

const turn = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Put an object on the road at sim (x, y, z), facing down the road, then turned `yaw` more about the road's
 * own up. It follows the road's heading, slope and bank (a car sits on its four wheels, 3.3.99), and the extra
 * yaw turns it on that surface: an oncoming car or a cow crossing leans with the road, not against it.
 */
export function place(o: THREE.Object3D, x: number, y: number, z: number, yaw = 0): void {
  toWorld(x, y, z, o.position);
  o.rotation.set(-pitchAt(z), yawAt(z), bankRoll(x, z), 'YXZ');
  if (yaw !== 0) o.quaternion.multiply(turn.setFromAxisAngle(UP, yaw));
}

/** Drawn ramp sizes: length up the slope and height at the lip. */
export const RAMP_LOOK = { roadL: 4, roadH: 0.7, trailL: 5.5, trailH: 0.9 };

/** Height of the ramp surface under sim (x, z), 0 off every ramp. */
export function rampLift(ramps: readonly Ramp[], x: number, z: number): number {
  for (const r of ramps) {
    const L = r.trail ? RAMP_LOOK.trailL : RAMP_LOOK.roadL;
    const d = r.z - z;
    if (d < 0 || d > L || Math.abs(x - r.x) > r.halfW) continue;
    return (r.trail ? RAMP_LOOK.trailH : RAMP_LOOK.roadH) * (1 - d / L);
  }
  return 0;
}

/** A wedge rising along +z from 0 at z = -len to h at z = 0, 2*halfW wide. Non-indexed, flat-shaded. */
export function wedge(halfW: number, len: number, h: number): THREE.BufferGeometry {
  const w = halfW;
  const A = [-w, 0, -len],
    B = [w, 0, -len],
    Cc = [-w, h, 0],
    D = [w, h, 0],
    E = [-w, 0, 0],
    F = [w, 0, 0];
  const tris = [A, D, B, A, Cc, D, E, F, D, E, D, Cc, A, E, Cc, B, D, F];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris.flat()), 3));
  g.computeVertexNormals();
  return g;
}
