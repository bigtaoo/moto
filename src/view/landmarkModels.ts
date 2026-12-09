// The landmarks' models (S07, 3.3.102; the other zones' in zoneModels.ts, the props' in propModels.ts): code-built, vertex-coloured, outlined like everything else (toon.ts),
// each built once and kept (`cached`). Every model stands on y = 0 with its face toward +z and reaches a
// little below 0, so a footing on uneven ground has nothing floating (landmarks.ts sinks it to the lowest
// ground under it). Built for the silhouette first: from the road they are seen at 40-150 m, often in fog.

import * as THREE from 'three';
import type { Mark } from './env';
import { box, cyl, prism } from './markShapes';
import * as props from './propModels';
import { Kit, cached, shared } from './toon';
import * as zones from './zoneModels';

/** A red barn with a white door and loft, and a tin silo at its side: about 18 m across, 11 high. */
function farm(): THREE.BufferGeometry {
  const k = new Kit(0.14)
    .add(box(10, 7, 14), 0xb8352b, { at: [0, 2.5, 0] })
    .add(prism(11.2, 4.4, 15), 0x5e3a30, { at: [0, 6, 0] })
    .add(prism(9.6, 3.6, 14.2), 0xb8352b, { at: [0, 6, 0], ink: false })
    .add(box(4, 4.4, 0.3), 0xf1ebe0, { at: [0, 2.2, 7] })
    .add(box(3.2, 3.6, 0.32), 0x8a2a22, { at: [0, 2.2, 7.02], ink: false })
    .add(box(1.8, 1.6, 0.3), 0xf1ebe0, { at: [0, 7.4, 7.05] })
    .add(cyl(2.2, 2.2, 12.5, 10), 0xc9ced2, { at: [8.2, 5, -2] })
    .add(new THREE.SphereGeometry(2.3, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0x8796a4, { at: [8.2, 11.2, -2] });
  // white bands round the silo, a couple of fence rails in front
  for (const y of [3, 6.5]) k.add(cyl(2.25, 2.25, 0.35, 10), 0xf1ebe0, { at: [8.2, y, -2], ink: false });
  for (const x of [-6, 6])
    k.add(box(4, 0.25, 0.2), 0xe6dccb, { at: [x, 1.1, 9] }).add(box(0.3, 1.5, 0.3), 0x7a5a40, { at: [x, 0.5, 9] });
  return k.build();
}

/** A white tower windmill with a dark cap and four sails, set as an X: about 15 m across the sails, 18 high. */
function windmill(): THREE.BufferGeometry {
  const k = new Kit(0.13)
    .add(cyl(2.1, 3.3, 12, 8), 0xf0e9dc, { at: [0, 5.5, 0] })
    .add(new THREE.ConeGeometry(2.7, 3, 8), 0x5a3c30, { at: [0, 12.9, 0] })
    .add(box(1.5, 2.6, 0.3), 0x5a3c30, { at: [0, 1.3, 3.2] })
    .add(box(1, 1.1, 0.3), 0x6d8fae, { at: [0, 7, 2.55], ink: false })
    .add(cyl(0.45, 0.45, 1.6, 8), 0x3a2a24, { at: [0, 12, 2.6], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // a spar from the hub and a lattice sail along its outer two thirds
    k.add(box(0.35, 7.6, 0.25), 0x4a342a, { at: [-sa * 3.8, 12 + ca * 3.8, 3.3], rot: [0, 0, a] });
    k.add(box(1.7, 5, 0.15), 0xe8dfcf, {
      at: [-sa * 4.9 - ca * 0.95, 12 + ca * 4.9 - sa * 0.95, 3.15],
      rot: [0, 0, a],
    });
  }
  return k.build();
}

/** Four round hay bales, two down, one up, one leaning: about 4 m across. */
function hay(): THREE.BufferGeometry {
  const bale = cyl(0.75, 0.75, 1.3, 9);
  const k = new Kit(0.05);
  for (const [x, y, z, ry] of [
    [-0.75, 0.68, 0, 0],
    [0.75, 0.68, 0, 0],
    [0, 1.95, 0, 0],
    [2.4, 0.68, 0.8, 0.9],
  ])
    k.add(bale, 0xd8b048, { at: [x, y, z], rot: [Math.PI / 2, ry, 0] });
  // the spiral faces: a lighter disc on each end that shows
  for (const [x, y] of [
    [-0.75, 0.68],
    [0.75, 0.68],
    [0, 1.95],
  ])
    k.add(cyl(0.6, 0.6, 0.04, 9), 0xecd48a, { at: [x, y, 0.66], rot: [Math.PI / 2, 0, 0], ink: false });
  return k.build();
}

/**
 * A flat-topped butte of layered rock, in a unit cylinder: 1 across the base (radius), 1 high, from -0.12
 * so a scaled footing goes well into the sand. Scaled per instance.
 */
function mesa(): THREE.BufferGeometry {
  return new Kit(0.012)
    .add(cyl(0.9, 1, 0.62, 7), 0xc98a5a, { at: [0, 0.19, 0] })
    .add(cyl(0.86, 0.9, 0.1, 7), 0xe0aa78, { at: [0, 0.55, 0], ink: false })
    .add(cyl(0.8, 0.86, 0.36, 7), 0xb8643c, { at: [0, 0.78, 0] })
    .add(cyl(0.83, 0.8, 0.05, 7), 0x8e452c, { at: [0, 0.985, 0] })
    .build();
}

/** A saguaro: a trunk and two arms that bend up, about 5 m tall. */
function cactus(): THREE.BufferGeometry {
  const green = 0x4f8c3c;
  const k = new Kit(0.06)
    .add(cyl(0.34, 0.4, 5, 7), green, { at: [0, 2.3, 0] })
    .add(new THREE.SphereGeometry(0.34, 7, 4), green, { at: [0, 4.8, 0] });
  for (const [s, y, up] of [
    [-1, 2.1, 1.7],
    [1, 2.8, 1.3],
  ]) {
    k.add(cyl(0.24, 0.24, 1.1, 6), green, { at: [s * 0.8, y, 0], rot: [0, 0, Math.PI / 2] })
      .add(cyl(0.24, 0.24, up, 6), green, { at: [s * 1.3, y + up / 2 - 0.1, 0] })
      .add(new THREE.SphereGeometry(0.24, 6, 3), green, { at: [s * 1.3, y + up - 0.1, 0] });
  }
  return k.build();
}

/** An oil pumpjack with its beam along x, the horse head to +x: about 8 m long, 5.5 high. */
function pumpjack(): THREE.BufferGeometry {
  const k = new Kit(0.08)
    .add(box(8, 0.8, 2), 0x6a6a70, { at: [0, 0, 0] })
    .add(box(0.35, 4.6, 0.35), 0x3a3a42, { at: [0, 2.5, 0.8], rot: [-0.2, 0, 0] })
    .add(box(0.35, 4.6, 0.35), 0x3a3a42, { at: [0, 2.5, -0.8], rot: [0.2, 0, 0] })
    .add(box(8, 0.55, 0.55), 0xe0a12a, { at: [0.3, 4.75, 0], rot: [0, 0, 0.08] })
    .add(box(1.2, 2.2, 0.62), 0xe0a12a, { at: [4.5, 4.4, 0], rot: [0, 0, 0.08] })
    .add(box(1.8, 1.6, 0.4), 0xa8382a, { at: [-2.6, 2.1, 0.6] })
    .add(box(1.8, 1.6, 0.4), 0xa8382a, { at: [-2.6, 2.1, -0.6] })
    .add(box(0.2, 2.6, 0.2), 0x3a3a42, { at: [-3.1, 3.4, 0], rot: [0, 0, 0.2] })
    .add(box(1.4, 1, 1.2), 0x6d6d74, { at: [-3, 0.9, 0] })
    .add(cyl(0.06, 0.06, 3.4, 4), 0x2a2a30, { at: [5, 2.4, 0], ink: false })
    .add(cyl(0.3, 0.4, 0.7, 6), 0x55555c, { at: [5, 0.5, 0] });
  return k.build();
}

const BUILD: Record<Mark, () => THREE.BufferGeometry> = {
  farm,
  windmill,
  hay,
  mesa,
  cactus,
  pumpjack,
  ...zones,
  ...props,
};

/** The model for a landmark, built on first use and kept across races. */
export function markGeo(m: Mark): THREE.BufferGeometry {
  return cached(`mark:${m}`, BUILD[m]);
}

/** A lighthouse's lamp room, lit. */
function lighthouseGlow(): THREE.BufferGeometry {
  return new Kit(0)
    .add(cyl(1.05, 1.05, 1.8, 10), 0xfff0a8, { at: [0, 21.6, 0] })
    .add(cyl(0.4, 0.4, 1.9, 6), 0xffffff, { at: [0, 21.6, 0] })
    .build();
}

/** A sign's neon on its board (zoneModels.neon): a pink frame, a cyan arrow, a row of yellow bulbs. No words. */
function neonGlow(): THREE.BufferGeometry {
  const pink = 0xff4fa8;
  const cyan = 0x3ff0ff;
  const k = new Kit(0)
    .add(box(6.7, 0.16, 0.1), pink, { at: [0, 7.7, 0.2] })
    .add(box(6.7, 0.16, 0.1), pink, { at: [0, 4.7, 0.2] })
    .add(box(0.16, 3.1, 0.1), pink, { at: [-3.3, 6.2, 0.2] })
    .add(box(0.16, 3.1, 0.1), pink, { at: [3.3, 6.2, 0.2] })
    .add(box(3.4, 0.26, 0.1), cyan, { at: [-0.4, 6.5, 0.2] })
    .add(box(1.3, 0.26, 0.1), cyan, { at: [1.05, 6.9, 0.2], rot: [0, 0, -0.75] })
    .add(box(1.3, 0.26, 0.1), cyan, { at: [1.05, 6.1, 0.2], rot: [0, 0, 0.75] });
  for (let i = 0; i < 6; i++) k.add(box(0.28, 0.28, 0.1), 0xffe14a, { at: [-2.5 + i, 5.3, 0.2] });
  return k.build();
}

const GLOW: Partial<Record<Mark, () => THREE.BufferGeometry>> = { lighthouse: lighthouseGlow, neon: neonGlow };

/** The lit parts of a landmark, drawn unlit (glowMaterial) over its model; null for most kinds. */
export function glowGeo(m: Mark): THREE.BufferGeometry | null {
  const build = GLOW[m];
  return build ? cached(`glow:${m}`, build) : null;
}

let glowMat: THREE.MeshBasicMaterial | null = null;
/** One unlit vertex-coloured material for every glowing part: fog still reaches it, the light doesn't. */
export function glowMaterial(): THREE.MeshBasicMaterial {
  glowMat ??= shared(new THREE.MeshBasicMaterial({ vertexColors: true }));
  return glowMat;
}
