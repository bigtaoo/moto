// The shape of the road: the bends and hills every piece of the course is placed against, and the ramp
// surfaces that sit on it. No three.js scene -- split out of track.ts in 3.3.34, which had grown to nine lines
// under the 500-line cap. The bends themselves come from the course's Bend (bend.ts, 3.3.99); everything that
// puts a sim point on the screen goes through toWorld here, so there is one formula.

import * as THREE from 'three';
import type { Ramp } from '../sim/road';
import { ROAD_HALF } from '../sim/config';
import { Bend } from './bend';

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
const BANK_W = ROAD_HALF + 2;
const BANK_FADE = 20;

/** Bank at z, as a slope across the road (Bend.bank). */
export function bankAt(z: number): number {
  return bend.bank(z);
}

/**
 * Height the bank adds at sim x: a plane tilted across the road and the barriers, easing back to level over
 * the next BANK_FADE m, so the trees and the far ground stay where they were.
 */
export function bankLift(x: number, z: number): number {
  const b = bend.bank(z);
  if (b === 0) return 0;
  const ax = Math.abs(x);
  if (ax <= BANK_W) return -x * b;
  if (ax >= BANK_W + BANK_FADE) return 0;
  return -Math.sign(x) * BANK_W * b * (1 - (ax - BANK_W) / BANK_FADE);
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

/**
 * Put an object on the road at sim (x, y, z), facing down the road, with optional extra yaw. On the banked
 * road it leans with the surface (a car sits on its four wheels); off it, it stands upright.
 */
export function place(o: THREE.Object3D, x: number, y: number, z: number, yaw = 0): void {
  toWorld(x, y, z, o.position);
  const roll = Math.abs(x) <= BANK_W ? Math.atan(bend.bank(z)) : 0;
  o.rotation.set(-pitchAt(z), yawAt(z) + yaw, roll, 'YXZ');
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
