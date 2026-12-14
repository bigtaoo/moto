// The shapes the landmark models are built from (landmarkModels.ts, zoneModels.ts, propModels.ts): boxes,
// cylinders, a gable prism, and a crash-test dummy in a few poses for the props. Every one is plain geometry
// a Kit (toon.ts) colours and outlines.

import * as THREE from 'three';
import type { Kit } from './toon';

/** A triangular prism along z, `w` wide and `h` high on y = 0 (a gable roof). */
export function prism(w: number, h: number, len: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, 1, 3, 1);
  g.rotateX(-Math.PI / 2); // a corner to +y, the axis along z
  g.scale(w / Math.sqrt(3), h / 1.5, len);
  g.translate(0, h / 3, 0);
  return g;
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (top: number, bottom: number, h: number, seg = 8) => new THREE.CylinderGeometry(top, bottom, h, seg);
export const ball = (r: number, w = 8, h = 5) => new THREE.SphereGeometry(r, w, h);

/** The crash-test dummy's yellow, and the black of its joints. */
export const DUMMY = 0xf2c230;
const JOINT = 0x2a2a30;

/**
 * A limb `len` long hung from `from` (x, y, z), swung `a` radians out from hanging straight down, to the
 * side `side` (+1: +x). Its middle, and the roll about z that points it there.
 */
export function limb(from: [number, number, number], len: number, a: number, side: number) {
  const at: [number, number, number] = [
    from[0] + side * Math.sin(a) * (len / 2),
    from[1] - Math.cos(a) * (len / 2),
    from[2],
  ];
  return { at, rot: [0, 0, side * a] as [number, number, number] };
}

/** How a dummy holds itself: standing and waving, sitting (on a bench, a ledge), or flattened on a wall. */
export type Pose = 'wave' | 'sit' | 'splat';

/**
 * A crash-test dummy facing +z with its feet (or seat) at `at`, about 1.8 m tall standing: a yellow body
 * with black joints and a half-black head. `body` recolours the torso, so a crowd isn't all one; `arms`, in
 * radians up from hanging, overrides the pose's (a seated crowd cheering); null leaves the arms off, for a
 * model whose arms move on their own (movers.ts).
 */
export function dummy(k: Kit, at: [number, number, number], pose: Pose, body = DUMMY, arms?: number | null): Kit {
  const [x, y, z] = at;
  // sitting, the hips are on the seat; standing, 0.9 up on the legs
  const hip = pose === 'sit' ? y + 0.12 : y + 0.9;
  const legOut = pose === 'splat' ? 0.35 : 0.05;
  const armOut = arms ?? (pose === 'splat' ? 2.1 : pose === 'wave' ? 2.6 : 0.5);
  if (pose === 'sit') {
    for (const s of [-1, 1])
      k.add(box(0.18, 0.18, 0.5), DUMMY, { at: [x + s * 0.12, hip - 0.02, z + 0.25] }).add(
        box(0.17, 0.5, 0.18),
        DUMMY,
        { at: [x + s * 0.12, hip - 0.27, z + 0.5] },
      );
  } else {
    for (const s of [-1, 1]) {
      const l = limb([x + s * 0.12, hip, z], 0.88, legOut, s);
      k.add(box(0.18, 0.88, 0.2), DUMMY, l);
    }
  }
  k.add(box(0.42, 0.18, 0.24), JOINT, { at: [x, hip, z] })
    .add(box(0.46, 0.58, 0.28), body, { at: [x, hip + 0.38, z] })
    .add(cyl(0.07, 0.07, 0.14, 5), JOINT, { at: [x, hip + 0.73, z], ink: false })
    .add(ball(0.17, 8, 6), DUMMY, { at: [x, hip + 0.9, z] })
    // the target mark: one black quarter-sphere on the face's side
    .add(new THREE.SphereGeometry(0.175, 6, 4, 0, Math.PI / 2, 0, Math.PI / 2), JOINT, {
      at: [x, hip + 0.9, z],
      ink: false,
    });
  if (arms === null) return k;
  for (const s of [-1, 1]) {
    // waving: one arm high, the other higher still
    const a = pose === 'wave' ? armOut - (s > 0 ? 0.25 : 0) : armOut;
    const l = limb([x + s * 0.3, hip + 0.62, z], 0.62, a, s);
    k.add(box(0.13, 0.62, 0.14), DUMMY, l);
  }
  return k;
}
