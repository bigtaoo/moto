// The landmarks' moving parts (T09 3.3.128): a windmill's sails, a pumpjack's beam, a ski lift's chairs and the
// arms of the dummies by the road. Their models (landmarkModels.ts, zoneModels.ts, propModels.ts) leave these
// out; each is built here once around its own pivot, and movers.ts stands it on its landmark every frame
// through an instance matrix. How each moves is a function of the race's scene time and the landmark's own
// phase (from where it stands), never a dice: the same race moves the same way every time it is drawn.

import * as THREE from 'three';
import type { Mark } from './env';
import { DUMMY, box, cyl } from './markShapes';
import { Kit, cached } from './toon';

/** One moving part of a kind of landmark. */
export interface Rig {
  /** How many of it one landmark carries. */
  n: number;
  /** The sphere round all of them, in the landmark's frame before its scale: height of the middle, radius. */
  cy: number;
  r: number;
  /** The part's model, round its pivot. */
  geo(): THREE.BufferGeometry;
  /** Part `i`'s matrix in the landmark's frame at scene time `t`, for a landmark of phase 0..1. */
  pose(t: number, i: number, phase: number, out: THREE.Matrix4): void;
}

const TAU = Math.PI * 2;
const v = new THREE.Vector3();

/** Four sails round the hub (landmarkModels.windmill: 12 m up, 3.2 out in front), turning a revolution in ~11 s. */
const sails: Rig = {
  n: 1,
  cy: 12,
  r: 8,
  geo: () =>
    cached('mover:sails', () => {
      const k = new Kit(0.13);
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        // a spar from the hub and a lattice sail along its outer two thirds
        k.add(box(0.35, 7.6, 0.25), 0x4a342a, { at: [-sa * 3.8, ca * 3.8, 0.1], rot: [0, 0, a] });
        k.add(box(1.7, 5, 0.15), 0xe8dfcf, {
          at: [-sa * 4.9 - ca * 0.95, ca * 4.9 - sa * 0.95, -0.05],
          rot: [0, 0, a],
        });
      }
      return k.build();
    }),
  pose: (t, _i, phase, out) => {
    out.makeRotationZ(-(t * 0.55 + phase * TAU)).setPosition(0, 12, 3.2);
  },
};

/** The walking beam and horse head (landmarkModels.pumpjack), rocking on the A-frame's top every five seconds. */
const beam: Rig = {
  n: 1,
  cy: 4.5,
  r: 5.5,
  geo: () =>
    cached('mover:beam', () =>
      new Kit(0.08)
        .add(box(8, 0.55, 0.55), 0xe0a12a, { at: [0.3, 0, 0] })
        .add(box(1.2, 2.2, 0.62), 0xe0a12a, { at: [4.5, -0.35, 0] })
        .build(),
    ),
  pose: (t, _i, phase, out) => {
    out.makeRotationZ(0.08 + 0.2 * Math.sin((t * TAU) / 5 + phase * TAU)).setPosition(0, 4.75, 0);
  },
};

/** Half the cable a chair rides (zoneModels.lift: 14 m along z, through the tower). */
const CABLE = 7;
/** Metres per second along it. */
const RIDE = 1.4;

/**
 * The lift's chairs, two up the line on one side and two down it on the other, hung from the cable 10.4 m up.
 * At the cable's ends a chair shrinks into it, so none pops out of the air.
 */
const chairs: Rig = {
  n: 4,
  cy: 9,
  r: 8,
  geo: () =>
    cached('mover:chair', () =>
      new Kit(0.06)
        .add(cyl(0.05, 0.05, 2, 4), 0x2a2a30, { at: [0, -1, 0], ink: false })
        .add(box(1.5, 0.16, 0.6), 0x2c4a8a, { at: [0, -2, 0] })
        .add(box(1.5, 0.8, 0.12), 0x2c4a8a, { at: [0, -1.6, -0.3] })
        .build(),
    ),
  pose: (t, i, phase, out) => {
    const side = i < 2 ? 1 : -1;
    const along =
      ((((t * RIDE + phase * 2 * CABLE + (i % 2) * CABLE) % (2 * CABLE)) + 2 * CABLE) % (2 * CABLE)) - CABLE;
    const z = side * along;
    const s = Math.max(0.001, Math.min(1, (CABLE - Math.abs(z)) / 1.5));
    out
      .makeRotationY(side > 0 ? 0 : Math.PI)
      .scale(v.set(s, s, s))
      .setPosition(side * 2.35, 10.4, z);
  },
};

/** The dummies by the road whose arms move (propModels.crowd): x, z, and the arms' angle at rest, up from hanging. */
export const WAVERS: readonly [number, number, number][] = [
  [-1.8, 0.2, 2.2],
  [-0.6, -0.3, 2.35],
  [1.8, -0.15, 2.65],
];
/** Shoulder height of a standing dummy (markShapes.dummy: hips 0.9 up, shoulders 0.62 over them). */
const SHOULDER = 1.52;
const ARM = 0.62;
/** Seconds a wave lasts, out of a cycle of WAVE_EVERY plus up to three more (the crowd's own). */
const WAVE = 2.4;
const WAVE_EVERY = 6;

/**
 * Two arms each for the three wavers, raised as they always were. Now and then (every 6-9 s, each crowd on
 * its own beat, each dummy a moment after the one before) they wave them for a couple of seconds.
 */
const arms: Rig = {
  n: WAVERS.length * 2,
  cy: 1.5,
  r: 3,
  geo: () =>
    cached('mover:arm', () => new Kit(0.06).add(box(0.13, ARM, 0.14), DUMMY, { at: [0, -ARM / 2, 0] }).build()),
  pose: (t, i, phase, out) => {
    const w = i >> 1;
    const s = i & 1 ? 1 : -1;
    const [x, z, rest] = WAVERS[w];
    // one arm high, the other higher still (as markShapes.dummy holds them)
    let a = rest - (s > 0 ? 0.25 : 0);
    const every = WAVE_EVERY + phase * 3;
    const u = (t + phase * every + w * 0.3) % every;
    if (u < WAVE) {
      const on = Math.sin((Math.PI * u) / WAVE);
      a += on * (0.45 * Math.sin(t * 11 + w * 1.7 + (s > 0 ? Math.PI : 0)) - 0.3);
    }
    out.makeRotationZ(s * a).setPosition(x + s * 0.3, SHOULDER, z);
  },
};

/** The moving part each kind of landmark has, if any. */
export const RIGS: Partial<Record<Mark, Rig>> = { windmill: sails, pumpjack: beam, lift: chairs, crowd: arms };
