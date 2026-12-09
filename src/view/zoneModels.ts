// The landmarks of the autumn woods, the snow and the dusk coast (S07, 3.3.103), built like the meadow's and
// the desert's (landmarkModels.ts): on y = 0, the face toward +z, reaching a little below 0, read first as a
// silhouette at 40-150 m. The glowing parts (the lighthouse's lamp, the sign's neon) are not here but in
// glowGeo (landmarkModels.ts), drawn unlit over these.

import * as THREE from 'three';
import { ball, box, cyl, prism } from './markShapes';
import { Kit } from './toon';

const WARM = 0xf2c86a; // a lit window
const STONE = 0x8a8580;

/** A red covered bridge along x over a creek that runs toward the road: about 21 m long, 7 high. */
export function bridge(): THREE.BufferGeometry {
  const k = new Kit(0.1)
    .add(box(3, 2.6, 6), STONE, { at: [-9.5, 0.6, 0] })
    .add(box(3, 2.6, 6), STONE, { at: [9.5, 0.6, 0] })
    .add(box(4.6, 0.3, 16), 0x4a7fa8, { at: [0, 0.15, 0], ink: false })
    .add(box(19, 0.5, 5), 0x5e4030, { at: [0, 2, 0] })
    .add(box(17, 3, 4.6), 0xa83a2c, { at: [0, 3.7, 0] })
    .add(box(12, 0.6, 4.66), 0x3a2420, { at: [0, 4.3, 0], ink: false })
    .add(prism(6, 2.4, 18.4), 0x4a3a34, { at: [0, 5.2, 0], rot: [0, Math.PI / 2, 0] });
  // the dark portals at both ends
  for (const s of [-1, 1]) k.add(box(0.2, 2.6, 3), 0x22181a, { at: [s * 8.52, 3.5, 0], ink: false });
  return k.build();
}

/** A log cabin with a stone chimney and a lit window: about 9 m across, 7.5 high. */
export function cabin(): THREE.BufferGeometry {
  const k = new Kit(0.1)
    .add(box(8, 3.4, 6), 0x7a4e2e, { at: [0, 1.6, 0] })
    .add(prism(9.4, 2.9, 7.2), 0x4a3328, { at: [0, 3.25, 0] })
    .add(box(1.3, 2.1, 0.2), 0x40281a, { at: [-1.6, 1.05, 3.05] })
    .add(box(1.5, 1.1, 0.2), WARM, { at: [1.8, 1.9, 3.05], ink: false })
    .add(box(1.1, 5, 1.1), STONE, { at: [2.9, 4, -1.2] });
  // the logs' seams
  for (const y of [0.8, 1.6, 2.4]) k.add(box(8.06, 0.12, 6.06), 0x553420, { at: [0, y, 0], ink: false });
  return k.build();
}

/** A heap of fallen leaves, low and wide: about 3.5 m across. Lies on the ground's tilt. */
export function leaves(): THREE.BufferGeometry {
  return new Kit(0.04)
    .add(ball(1, 9, 5), 0xd8762a, { scale: [1.6, 0.55, 1.3] })
    .add(ball(1, 8, 4), 0xb8402a, { at: [0.9, 0.05, 0.5], scale: [0.9, 0.42, 0.8] })
    .add(ball(1, 8, 4), 0xe0b030, { at: [-0.9, 0, -0.4], scale: [0.85, 0.36, 0.75] })
    .build();
}

/** A ski-lift tower, the line running toward the road (z), two chairs on it: about 12 m high, 15 m along. */
export function lift(): THREE.BufferGeometry {
  const k = new Kit(0.06)
    .add(box(1.6, 0.8, 1.6), 0xb0aca6, { at: [0, 0.1, 0] })
    .add(cyl(0.32, 0.42, 11, 8), 0x6a7078, { at: [0, 5.6, 0] })
    .add(box(5.2, 0.45, 0.5), 0xe0a12a, { at: [0, 11.1, 0] });
  for (const s of [-1, 1])
    k.add(box(0.6, 0.5, 1.6), 0x2a2a30, { at: [s * 2.35, 10.7, 0] }).add(cyl(0.05, 0.05, 14, 4), 0x2a2a30, {
      at: [s * 2.35, 10.4, 0],
      rot: [Math.PI / 2, 0, 0],
      ink: false,
    });
  // a chair on each side, one coming, one going
  for (const [x, z] of [
    [2.35, 4.5],
    [-2.35, -5],
  ])
    k.add(cyl(0.05, 0.05, 2, 4), 0x2a2a30, { at: [x, 9.4, z], ink: false })
      .add(box(1.5, 0.16, 0.6), 0x2c4a8a, { at: [x, 8.4, z] })
      .add(box(1.5, 0.8, 0.12), 0x2c4a8a, { at: [x, 8.8, z - 0.3] });
  return k.build();
}

/** A snowman in a hat and a red scarf, stick arms out: about 3 m tall. */
export function snowman(): THREE.BufferGeometry {
  const white = 0xf4f6fa;
  const ink = 0x1e1e24;
  const k = new Kit(0.05)
    .add(ball(0.72, 9, 6), white, { at: [0, 0.55, 0] })
    .add(ball(0.52, 9, 6), white, { at: [0, 1.6, 0] })
    .add(ball(0.37, 8, 5), white, { at: [0, 2.3, 0] })
    .add(cyl(0.46, 0.46, 0.06, 9), ink, { at: [0, 2.6, 0] })
    .add(cyl(0.3, 0.3, 0.5, 9), ink, { at: [0, 2.86, 0] })
    .add(new THREE.ConeGeometry(0.07, 0.45, 5), 0xe0762a, { at: [0, 2.28, 0.55], rot: [Math.PI / 2, 0, 0] })
    .add(cyl(0.42, 0.44, 0.15, 9), 0xc0302a, { at: [0, 1.98, 0] })
    .add(box(0.15, 0.55, 0.06), 0xc0302a, { at: [0.24, 1.72, 0.38], ink: false });
  for (const s of [-1, 1])
    k.add(box(0.06, 1, 0.06), 0x5a3a24, { at: [s * 0.85, 1.85, 0], rot: [0, 0, -s * 1.05] }).add(
      box(0.08, 0.08, 0.04),
      ink,
      { at: [s * 0.13, 2.4, 0.35], ink: false },
    );
  for (const y of [1.55, 1.8]) k.add(box(0.09, 0.09, 0.05), ink, { at: [0, y, 0.51], ink: false });
  return k.build();
}

/** An alpine chalet: a steep snowed roof, a balcony, lit windows. About 13 m across, 10 high. */
export function chalet(): THREE.BufferGeometry {
  const wood = 0x8a5a36;
  return new Kit(0.12)
    .add(box(10, 3.4, 9), wood, { at: [0, 1.5, 0] })
    .add(box(10.1, 1.3, 9.1), 0xd8d4cc, { at: [0, 0.5, 0], ink: false })
    .add(prism(13, 7, 10.4), 0x4a3028, { at: [0, 2.9, 0] })
    .add(prism(13.4, 7.2, 9.6), 0xf2f5fa, { at: [0, 3.1, 0], ink: false })
    .add(box(2.6, 2.2, 0.2), WARM, { at: [0, 5, 5.25], ink: false })
    .add(box(8, 0.25, 1.6), wood, { at: [0, 3.3, 5.3] })
    .add(box(8, 0.8, 0.12), 0x6a4026, { at: [0, 3.85, 6.05] })
    .add(box(1.4, 2.2, 0.2), 0x40281a, { at: [-2.5, 1.1, 4.55] })
    .add(box(1.7, 1.2, 0.2), WARM, { at: [2.2, 1.8, 4.55], ink: false })
    .build();
}

/** A red and white lighthouse with a keeper's house: about 25 m high. Its lamp is in glowGeo. */
export function lighthouse(): THREE.BufferGeometry {
  const k = new Kit(0.12);
  for (let i = 0; i < 5; i++)
    k.add(cyl(2.4 - (i + 1) * 0.25, 2.4 - i * 0.25, 4, 10), i % 2 ? 0xc0322a : 0xf2eee6, { at: [0, 1.9 + i * 4, 0] });
  k.add(cyl(1.75, 1.75, 0.3, 10), 0x2a2a30, { at: [0, 20, 0] })
    .add(cyl(1.7, 1.7, 0.5, 10), 0x2a2a30, { at: [0, 20.5, 0], ink: false })
    .add(new THREE.ConeGeometry(1.35, 1.6, 10), 0xc0322a, { at: [0, 23.1, 0] })
    .add(box(5, 3, 4), 0xf2eee6, { at: [4.2, 1.3, 0] })
    .add(prism(5.6, 1.8, 4.6), 0xc0322a, { at: [4.2, 2.8, 0], rot: [0, Math.PI / 2, 0] });
  return k.build();
}

/** A palm, its trunk leaning, fronds drooping from the top: about 8 m tall. */
export function palm(): THREE.BufferGeometry {
  const k = new Kit(0.05);
  for (let i = 0; i < 6; i++)
    k.add(cyl(0.22, 0.27, 1.45, 6), i % 2 ? 0x8a6a48 : 0x7a5c3e, {
      at: [0.045 * i * i, 0.6 + 1.35 * i, 0],
      rot: [0, 0, -0.09 * i],
    });
  const top: [number, number, number] = [1.3, 8.1, 0];
  for (let j = 0; j < 7; j++) {
    const leaf = box(0.75, 0.06, 3.4)
      .translate(0, 0, 1.6)
      .rotateX(0.55)
      .rotateY((j * Math.PI * 2) / 7);
    k.add(leaf, j % 2 ? 0x3f8a3a : 0x4f9a40, { at: top });
  }
  for (const [x, z] of [
    [0.25, 0.2],
    [-0.2, 0.15],
    [0, -0.25],
  ])
    k.add(ball(0.2, 6, 4), 0x5a3e24, { at: [top[0] + x, top[1] - 0.35, z], ink: false });
  return k.build();
}

/** A roadside sign board on two posts, dark until its neon (glowGeo) is drawn on it: 7 m wide, 8 high. */
export function neon(): THREE.BufferGeometry {
  return new Kit(0.1)
    .add(cyl(0.16, 0.16, 6, 6), 0x2a2a30, { at: [-2.5, 2.9, -0.1] })
    .add(cyl(0.16, 0.16, 6, 6), 0x2a2a30, { at: [2.5, 2.9, -0.1] })
    .add(box(7.2, 3.4, 0.3), 0x1e1a2e, { at: [0, 6.2, 0] })
    .build();
}
