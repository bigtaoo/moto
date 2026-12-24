// The container quay (G18a, licence class C's road). One side is the sea: gantry cranes straddle the quay's edge
// and swing boxes over the ships moored along it. The other is the yard: container stacks in rows, transit sheds
// behind them. Container lorries in the traffic, forklifts across the road. Built like every other roadside:
// code-made, vertex-coloured, outlined; no words and nobody's livery.

import * as THREE from 'three';
import { Prng } from '../../sim/rng';
import type { Chunks, Placed } from '../chunks';
import type { Rig } from '../moverModels';
import { box, cyl, dummy, prism } from '../markShapes';
import { CAR_INK, PAINT, cbox, chassis } from '../props';
import { toWorld, yawAt } from '../road';
import { Kit, cached, paintedMaterial, toonMaterial } from '../toon';
import { groundAt, groundLift } from '../track';
import type { Dress, ZonePack } from './pack';

const RED = 0xe2572a;
const WHITE = 0xf1ede2;
const DARK = 0x2c2e36;
const STEEL = 0x8b95a0;
const YELLOW = 0xf2c230;
const GLASS = 0x7fa8c8;
/** The boxes' paint: worn primaries, as a yard has. */
const BOXES = [0xc8452e, 0x2f6fae, 0x3c8f5a, 0xe0a030, 0xb9552a, 0x7c4a8c, 0x3f9aa8, 0xd9d4c4];

/** The quay's edge, m from the road's middle; past it, the sea. */
const QUAY = 50;
const CRANE_X = 41;
/** The crane's legs, along the road and across it. */
const LEG = 6.4;

/** Which side the sea is on, sim x: fixed by the race. */
const sea = (seed: number): 1 | -1 => (seed % 2 ? 1 : -1);

/** A gantry crane on its rails, its boom out over the water (-z): 30 m high, 50 from end to end. */
function crane(): THREE.BufferGeometry {
  const k = new Kit(0.15);
  for (const x of [-LEG, LEG]) {
    for (const z of [-LEG, LEG])
      k.add(box(1, 17.4, 1), RED, { at: [x, 9.3, z] })
        .add(box(3.4, 1.1, 1.3), DARK, { at: [x, 0.5, z] })
        .add(box(1.04, 1.5, 1.04), WHITE, { at: [x, 4.4, z], ink: false });
    k.add(box(0.9, 1.1, 13), RED, { at: [x, 10.6, 0] }).add(box(0.35, 0.35, 14.6), RED, {
      at: [x, 14.1, 0],
      rot: [0.5, 0, 0],
      ink: false,
    });
  }
  for (const z of [-LEG, LEG]) k.add(box(13.6, 1.3, 1), RED, { at: [0, 17.6, z] });
  // the boom: two girders tied every few metres, a stripe at the tip
  for (const x of [-1.7, 1.7]) {
    k.add(box(0.7, 1.4, 50), RED, { at: [x, 19, -11.5] })
      .add(box(0.74, 1.44, 4), WHITE, { at: [x, 19, -33], ink: false })
      .add(box(0.6, 10.5, 0.6), RED, { at: [x * 0.8, 24.3, -5], rot: [-0.12, 0, 0] })
      .add(box(0.6, 10, 0.6), RED, { at: [x * 0.8, 24, -2.4], rot: [0.32, 0, 0] })
      // the stays, from the top to the tip and to the back
      .add(box(0.22, 0.22, 27.5), DARK, { at: [x * 0.8, 24.5, -17.8], rot: [-0.34, 0, 0], ink: false })
      .add(box(0.22, 0.22, 18), DARK, { at: [x * 0.8, 24.6, 3.6], rot: [0.62, 0, 0], ink: false });
  }
  for (const z of [-35, -27, -19, -11, 0, 9]) k.add(box(4, 0.6, 0.6), RED, { at: [0, 19.2, z], ink: false });
  return k
    .add(box(5, 3.4, 6), WHITE, { at: [0, 21.6, 8.6] })
    .add(box(5.1, 0.7, 6.1), RED, { at: [0, 20.6, 8.6], ink: false })
    .add(box(1.8, 0.9, 0.2), DARK, { at: [0, 22.2, 11.6], ink: false })
    .add(box(1.8, 2, 2), GLASS, { at: [3.6, 17, -7.5] })
    .build();
}

/** The crane's lamps: along the boom, on its legs and red at its two high ends. */
function craneGlow(): THREE.BufferGeometry {
  const k = new Kit(0);
  for (const z of [-28, -16, 3]) k.add(box(2.4, 0.2, 0.7), 0xfff3c8, { at: [0, 18.2, z] });
  for (const x of [-LEG, LEG]) k.add(box(0.9, 0.5, 0.2), 0xfff3c8, { at: [x, 16.2, LEG + 0.6] });
  return k
    .add(box(0.7, 0.7, 0.7), 0xff4030, { at: [0, 20.1, -36.4] })
    .add(box(0.7, 0.7, 0.7), 0xff4030, { at: [0, 29.8, -4.2] })
    .build();
}

/** The trolley under the boom with a box on its cables: out over the ship, a wait, and back over the quay. */
const hoist: Rig = {
  n: 1,
  cy: 14,
  r: 34,
  geo: () =>
    cached('mover:hoist', () => {
      const k = new Kit(0.1)
        .add(box(3.6, 0.7, 2.6), DARK, { at: [0, 0, 0] })
        .add(box(6.2, 0.4, 2.2), YELLOW, { at: [0, -5.6, 0] })
        .add(box(6.1, 2.6, 2.4), 0x2f6fae, { at: [0, -7.2, 0] });
      for (const x of [-1.3, 1.3])
        for (const z of [-0.8, 0.8]) k.add(box(0.1, 5.4, 0.1), DARK, { at: [x, -2.9, z], ink: false });
      return k.build();
    }),
  pose(t, _i, phase, out) {
    const u = ((t / 22 + phase) % 1) * 2;
    const go = Math.max(0, Math.min(1, (u < 1 ? u : 2 - u) * 1.5 - 0.25));
    const at = go * go * (3 - 2 * go);
    out.makeRotationX(0.05 * Math.sin(t * 1.4 + phase * 6)).setPosition(0, 17.9, 2 - 28 * at);
  },
};

/** A container ship moored side on: a long hull, her stacks and the bridge aft. On the water at y = 0. */
function ship(): THREE.BufferGeometry {
  const hull = 0x26456a;
  const k = new Kit(0.16)
    .add(box(68, 8, 13), hull, { at: [0, 1.6, 0] })
    .add(box(9.2, 8, 9.2), hull, { at: [34, 1.6, 0], rot: [0, Math.PI / 4, 0] })
    .add(box(68.1, 0.8, 13.1), 0xb23a2c, { at: [0, 0.4, 0], ink: false })
    .add(box(68.1, 0.5, 13.1), WHITE, { at: [0, 4.7, 0], ink: false })
    .add(box(7, 13, 11.5), WHITE, { at: [-28, 11.5, 0] })
    .add(box(4, 2.4, 13.4), WHITE, { at: [-27, 17, 0] })
    .add(box(4.1, 1, 13.5), DARK, { at: [-27, 17.2, 0], ink: false })
    .add(box(3, 5, 4), 0xe0a030, { at: [-31.6, 19, 0] })
    .add(cyl(0.15, 0.2, 7, 5), DARK, { at: [32, 8.5, 0], ink: false });
  for (const y of [9, 12]) k.add(box(5, 0.9, 11.6), DARK, { at: [-28, y, 0], ink: false });
  // her stacks: bays of boxes, higher amidships
  [2, 3, 4, 3, 3, 2].forEach((n, i) => {
    for (let j = 0; j < n; j++)
      for (const z of [-3.2, 3.2])
        k.add(box(7.6, 2.5, 6.2), BOXES[(i * 3 + j * 5 + (z > 0 ? 1 : 4)) % BOXES.length], {
          at: [-19 + i * 8.6, 6.9 + j * 2.6, z],
          ink: j === n - 1,
        });
  });
  return k.build();
}

/** The ship's lit ports. */
function shipGlow(): THREE.BufferGeometry {
  const k = new Kit(0);
  for (let i = 0; i < 4; i++)
    for (const y of [9, 12]) k.add(box(0.8, 0.5, 11.8), 0xffe9a0, { at: [-30.1 + i * 1.4, y, 0] });
  return k.add(box(0.5, 0.5, 0.5), 0xff4030, { at: [32, 12.2, 0] }).build();
}

/** A transit shed, its loading doors to the road (+z): 46 m long, two bays under one roof line. */
function shed(): THREE.BufferGeometry {
  const k = new Kit(0.14).add(box(46, 9.5, 19), 0xb9c4c8, { at: [0, 4.2, 0] });
  for (const x of [-11.5, 11.5]) {
    k.add(prism(23.6, 3.4, 20), 0x5c7f92, { at: [x, 8.9, 0] }).add(prism(20.4, 2.7, 0.3), 0xd2dadc, {
      at: [x, 9, 9.95],
      ink: false,
    });
    k.add(box(2.6, 1.2, 2.6), STEEL, { at: [x, 12.2, -2] });
  }
  k.add(box(46.2, 1, 0.3), RED, { at: [0, 7.6, 9.55], ink: false });
  for (let i = 0; i < 5; i++) {
    const x = -17.6 + i * 8.8;
    k.add(box(5.6, 5.2, 0.3), i === 1 ? DARK : 0xe8e2d2, { at: [x, 2.7, 9.55] });
    if (i !== 1) for (const y of [1.4, 2.7, 4]) k.add(box(5.5, 0.16, 0.1), STEEL, { at: [x, y, 9.75], ink: false });
    for (const s of [-1, 1]) k.add(box(0.5, 1.6, 0.6), YELLOW, { at: [x + s * 3.4, 0.7, 9.9], ink: false });
  }
  return k.build();
}

/** The lamps over a shed's doors, and the one that is open. */
function shedGlow(): THREE.BufferGeometry {
  const k = new Kit(0).add(box(4.6, 3.9, 0.1), 0xd89a48, { at: [-8.8, 2.4, 9.76] });
  for (let i = 0; i < 5; i++) k.add(box(1.6, 0.3, 0.5), 0xfff3c8, { at: [-17.6 + i * 8.8, 6.2, 9.9] });
  return k.build();
}

/** A forklift with a crate up and a dummy at the wheel; front +z. */
function forklift(): THREE.BufferGeometry {
  return cached('forklift', () => {
    const k = new Kit(0.04)
      .add(cbox(1.15, 0.62, 1.5, 0.12), 0xf07a20, { at: [0, 0.66, -0.35] })
      .add(cbox(1.2, 0.5, 0.45, 0.12), DARK, { at: [0, 0.75, -1.12] })
      .add(cbox(1.2, 0.08, 1.15, 0.03), DARK, { at: [0, 2.15, -0.35] })
      // the crate on the forks
      .add(cbox(1.2, 0.9, 0.95, 0.05), 0xc0904e, { at: [0, 0.98, 1.12] })
      .add(cbox(1.24, 0.12, 0.99, 0.02), 0x8a6232, { at: [0, 0.98, 1.12], ink: false });
    dummy(k, [0, 1.0, -0.6], 'sit', undefined, 1.1);
    for (const x of [-0.52, 0.52]) {
      k.add(box(0.07, 1.2, 0.07), DARK, { at: [x, 1.55, -0.85], ink: false })
        .add(box(0.07, 1.2, 0.07), DARK, { at: [x, 1.55, 0.15], ink: false })
        .add(box(0.12, 2.2, 0.14), STEEL, { at: [x * 0.7, 1.2, 0.52] })
        .add(box(0.16, 0.08, 1.2), STEEL, { at: [x * 0.7, 0.46, 1.1], ink: false });
      for (const [z, r] of [
        [0.2, 0.34],
        [-0.95, 0.27],
      ])
        k.add(cyl(r, r, 0.26, 10).rotateZ(Math.PI / 2), DARK, { at: [x * 1.12, r, z] }).add(
          cyl(r * 0.5, r * 0.5, 0.28, 8).rotateZ(Math.PI / 2),
          YELLOW,
          { at: [x * 1.12, r, z], ink: false },
        );
    }
    return k.add(box(0.2, 0.14, 0.2), 0xffb020, { at: [0, 2.26, -0.35], ink: false }).build();
  });
}

/** A stubby lorry, the cab every car has with `load` behind it. */
const lorry = (load: (k: Kit) => Kit) => () =>
  chassis(
    load(
      new Kit(CAR_INK)
        .add(cbox(1.76, 1.25, 1.15, 0.14), WHITE, { at: [0, 1.2, 1.5] })
        .add(cbox(1.6, 0.52, 0.1, 0.04), GLASS, { at: [0, 1.5, 2.06], ink: false })
        .add(cbox(1.8, 0.4, 0.6, 0.04), GLASS, { at: [0, 1.5, 1.6], ink: false })
        .add(cbox(1.7, 0.2, 3.2, 0.04), DARK, { at: [0, 0.68, -0.6] }),
    ),
    4.3,
  );

/** The lorries: one with a box of its own colour, doors to the back; one with drums. */
const cars = {
  2: lorry((k) => {
    k.add(cbox(1.86, 1.66, 3.0, 0.05), 0xffffff, { at: [0, 1.62, -0.65], ...PAINT });
    for (const x of [-0.42, 0.42]) {
      k.add(cbox(0.76, 1.46, 0.04, 0.01), 0xdedede, { at: [x, 1.62, -2.16], ink: false, ...PAINT });
      for (const s of [-0.18, 0.18]) k.add(box(0.05, 1.5, 0.05), DARK, { at: [x + s, 1.62, -2.2], ink: false });
    }
    for (let i = 0; i < 6; i++)
      k.add(box(1.9, 1.4, 0.08), 0xc4c4c4, { at: [0, 1.62, -1.9 + i * 0.5], ink: false, ...PAINT });
    return k;
  }),
  3: lorry((k) => {
    k.add(cbox(1.8, 0.14, 3.1, 0.03), 0xffffff, { at: [0, 0.86, -0.65], ...PAINT });
    for (const x of [-0.45, 0.45])
      for (const z of [-1.7, -0.75, 0.2])
        k.add(cyl(0.4, 0.4, 1, 10), 0xffffff, { at: [x, 1.43, z], ...PAINT }).add(cyl(0.42, 0.42, 0.1, 10), STEEL, {
          at: [x, 1.5, z],
          ink: false,
        });
    return k;
  }),
};

/** A forty-foot box on its long side, ribbed, its doors to the camera coming up the road (-z). */
function container(): THREE.BufferGeometry {
  return cached('container', () => {
    const k = new Kit(0.07).add(box(2.44, 2.56, 12), 0xffffff, { at: [0, 1.28, 0], ...PAINT });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++)
        k.add(new THREE.PlaneGeometry(0.5, 2.2).rotateY((s * Math.PI) / 2), 0xc2c2c2, {
          at: [s * 1.235, 1.28, -5 + i * 1.66],
          ink: false,
          ...PAINT,
        });
      for (const x of [0.3, 0.85])
        k.add(new THREE.PlaneGeometry(0.09, 2.3).rotateY(Math.PI), WHITE, { at: [s * x, 1.28, -6.02], ink: false });
    }
    return k
      .add(new THREE.PlaneGeometry(0.1, 2.5).rotateY(Math.PI), DARK, { at: [0, 1.28, -6.015], ink: false })
      .build();
  });
}

const EDGE = 10;
/** Ten metres of quay, water at +x: the crane's two rails, the painted kerb, a bollard and its fender. */
function quay(): THREE.BufferGeometry {
  return cached('quay', () => {
    const k = new Kit(0.06);
    for (const x of [CRANE_X - LEG, CRANE_X + LEG])
      k.add(box(1.5, 0.05, EDGE), 0x86887f, { at: [x, 0.06, 0], ink: false }).add(box(0.3, 0.12, EDGE), DARK, {
        at: [x, 0.1, 0],
        ink: false,
      });
    for (let i = 0; i < 4; i++)
      k.add(box(0.9, 1.1, EDGE / 4), i % 2 ? DARK : YELLOW, { at: [QUAY, 0.25, (i - 1.5) * (EDGE / 4)], ink: false });
    return k
      .add(cyl(0.45, 0.3, 0.9, 8), DARK, { at: [QUAY - 1.6, 0.45, 0] })
      .add(cyl(0.3, 0.3, 0.12, 8), WHITE, { at: [QUAY - 1.6, 0.95, 0], ink: false })
      .build();
  });
}

const o = new THREE.Object3D();
/** Something `model`-framed (its own +x out from the road's middle line's side) at sim (x, z), on the ground. */
function stand(x: number, z: number, y: number, yaw = 0): THREE.Matrix4 {
  toWorld(x, 0, z, o.position);
  o.position.y = groundAt(x, z) + y;
  o.rotation.set(0, yawAt(z) + yaw, 0);
  o.scale.setScalar(1);
  o.updateMatrix();
  return o.matrix.clone();
}

function dress(C: Chunks, { env, seed, length, free }: Dress): void {
  const rnd = new Prng(seed * 59 + 7);
  const far = length + 300;
  const s = sea(seed);

  // the sea: slate and foam, low waves in rows across the wind
  const deep = new THREE.Color(env.zenith).multiplyScalar(0.55);
  const lit = new THREE.Color(env.sky).lerp(deep, 0.45);
  const k = new THREE.Color();
  const xs = [QUAY, 56, 64, 74, 88, 108, 134, 160].map((x) => x * s);
  if (s < 0) xs.reverse();
  C.strips(
    -60,
    length + 320,
    toonMaterial({ vertexColors: true }),
    xs,
    (x, z) => groundLift(x) + 0.16 + 0.12 * Math.sin(z * 0.9 + x * 0.7),
    (x, z) => k.copy(deep).lerp(lit, 0.5 + 0.5 * Math.sin(z * 0.45 + x * 1.3) * Math.sin(z * 0.11 - x * 0.31)),
  );
  const edge: Placed[] = [];
  for (let z = -55; z < far; z += EDGE) {
    // the piece is laid out from the road's middle: stood there, its water side turned to the sea
    toWorld(0, 0, z, o.position);
    o.position.y = groundAt(s * CRANE_X, z);
    o.rotation.set(0, yawAt(z) + (s > 0 ? Math.PI : 0), 0);
    o.updateMatrix();
    edge.push({ z, m: o.matrix.clone() });
  }
  C.sliced(quay(), paintedMaterial(), edge);

  // the yard: rows of stacks on the land side, a thinner one before the cranes
  const boxes: Placed[] = [];
  const row = (side: number, x: number, most: number, chance: number) => {
    let up = 0;
    for (let z = 24; z < far; z += 13.2) {
      // stacks come in runs, with lanes between them
      up = rnd.float() < 0.3 ? rnd.int(most + 1) : up;
      const n = rnd.float() < chance ? Math.max(0, up - (rnd.float() < 0.4 ? 1 : 0)) : 0;
      const jog = (rnd.float() - 0.5) * 0.7;
      if (!n || !free(side * x, z, 5)) continue;
      for (let i = 0; i < n; i++)
        boxes.push({
          z,
          m: stand(side * x, z + jog * (i + 1) * 0.5, i * 2.58 - 0.05),
          c: new THREE.Color(BOXES[rnd.int(BOXES.length)]),
        });
    }
  };
  row(-s, 19.5, 2, 0.75);
  row(-s, 22.3, 3, 0.85);
  row(-s, 25.1, 4, 0.9);
  row(-s, 35, 5, 0.8);
  row(-s, 37.8, 5, 0.8);
  row(s, 22, 2, 0.6);
  row(s, 24.8, 2, 0.6);
  C.sliced(container(), paintedMaterial(), boxes);
}

export const harbour: ZonePack = {
  key: 'harbour',
  cars,
  rules: {
    crane: { every: 190, x: [CRANE_X, CRANE_X], r: 8, upright: true, s: [1, 1], facing: 'road', side: 1 },
    ship: { every: 300, x: [61, 62], r: 9, upright: true, s: [1, 1], facing: 'road', side: 1 },
    shed: { every: 150, x: [56, 62], r: 11, upright: true, s: [1, 1.08], facing: 'road', side: -1 },
  },
  models: { crane, ship, shed },
  glow: { crane: craneGlow, ship: shipGlow, shed: shedGlow },
  rigs: { crane: hoist },
  hazard: forklift,
  side: sea,
  off: (x, r, seed) => x * sea(seed) + r > QUAY - 2,
  bare: (x) => Math.abs(x) > 16.5,
  dress,
};
