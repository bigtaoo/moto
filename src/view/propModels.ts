// The crash-test props every zone has (S07, 3.3.103): a test wall with a dummy flattened on it, a target
// board, a grandstand of seated dummies, and dummies by the road cheering. Built like the landmarks
// (landmarkModels.ts): on y = 0, the face toward +z (the road).

import type * as THREE from 'three';
import { DUMMY, box, cyl, dummy } from './markShapes';
import { Kit } from './toon';

const INK = 0x1e1e24;
const CONCRETE = 0xb8b8b4;

/** A concrete crash wall with a striped band, a stack of tyres and a dummy flattened on it: 8 m wide. */
export function wall(): THREE.BufferGeometry {
  const k = new Kit(0.1)
    .add(box(8, 3.3, 2), CONCRETE, { at: [0, 1.5, 0] })
    .add(box(8.04, 0.7, 2.04), DUMMY, { at: [0, 2.6, 0], ink: false });
  for (let i = -3; i <= 3; i++)
    k.add(box(0.38, 0.8, 0.05), INK, { at: [i * 1.1, 2.6, 1.03], rot: [0, 0, 0.6], ink: false });
  for (let i = 0; i < 3; i++) k.add(cyl(0.55, 0.55, 0.36, 10), INK, { at: [-3, 0.2 + i * 0.38, 1.7] });
  return dummy(k, [0.8, 0.5, 1.15], 'splat').build();
}

/** The crash-test target on an A-frame easel: the disc about 4.6 m across, 6 m high. */
export function target(): THREE.BufferGeometry {
  const wood = 0x6a5038;
  const k = new Kit(0.08);
  for (const s of [-1, 1]) k.add(box(0.3, 5.6, 0.3), wood, { at: [s * 1.5, 2.6, -0.3], rot: [0, 0, s * 0.2] });
  k.add(box(0.3, 4.4, 0.3), wood, { at: [0, 2, -1.3], rot: [-0.4, 0, 0] })
    .add(box(3.8, 0.3, 0.3), wood, { at: [0, 1.4, -0.2] })
    .add(cyl(2.4, 2.4, 0.25, 18), 0xe8e8e4, { at: [0, 3.6, 0], rot: [Math.PI / 2, 0, 0] })
    .decal(2, DUMMY, { at: [0, 3.6, 0.14] });
  return k.build();
}

/** A small grandstand: three tiers of benches under a roof, a dozen dummies on them: 13 m wide. */
export function stand(): THREE.BufferGeometry {
  const k = new Kit(0.1);
  const tops = [0.9, 1.8, 2.7];
  tops.forEach((y, i) => {
    const z = 1.5 - i * 1.5;
    k.add(box(12, y, 1.5), 0x9a9aa0, { at: [0, y / 2 - 0.1, z] }).add(box(12, 0.14, 1.4), 0x3a6ab8, {
      at: [0, y - 0.05, z],
      ink: false,
    });
  });
  k.add(box(12, 6, 0.3), 0x2f4f8a, { at: [0, 2.9, -2.4] }).add(box(13, 0.25, 5.6), 0xe0e0dc, { at: [0, 5.9, -0.2] });
  for (const s of [-1, 1]) k.add(box(0.25, 5.8, 0.25), 0x5a5a60, { at: [s * 6.2, 2.9, 2.2] });
  const bodies = [DUMMY, 0xe0e4ea, 0xe06a2a, DUMMY];
  tops.forEach((y, i) => {
    for (let j = 0; j < 4; j++) {
      const x = -4.5 + j * 3 + (i % 2) * 0.8;
      // every third one is up on its feet on the bench cheering, arms high
      dummy(k, [x, y, 1.5 - i * 1.5 - 0.25], (i + j) % 3 ? 'sit' : 'wave', bodies[(i + j) % 4]);
    }
  });
  return k.build();
}

/**
 * Four dummies by the road cheering the riders on, one with a flag: about 4.5 m across. Three of them have
 * no arms here: theirs wave on their own (moverModels.ts, WAVERS, which keeps these places).
 */
export function crowd(): THREE.BufferGeometry {
  const k = new Kit(0.06);
  const at: [number, number, number][] = [
    [-1.8, 0, 0.2],
    [-0.6, 0, -0.3],
    [0.6, 0, 0.25],
    [1.8, 0, -0.15],
  ];
  const bodies = [DUMMY, 0xe06a2a, 0xe0e4ea, DUMMY];
  at.forEach((p, i) => dummy(k, p, 'wave', bodies[i], i === 2 ? 0.4 : null));
  // the third keeps its arms down and holds up a flag
  k.add(cyl(0.04, 0.04, 3, 4), 0x2a2a30, { at: [0.95, 1.5, 0.3], ink: false }).add(box(1.1, 0.65, 0.04), 0xc0302a, {
    at: [1.5, 2.7, 0.3],
  });
  return k.build();
}
