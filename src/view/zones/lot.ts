// The supermarket's car park (G18a, licence class B's road). Painted bays and rows of parked cars on both sides,
// trolley shelters, tall lamps, the shop's own long front behind them, a turning price sign and a wind dancer
// flailing for custom. Taxis and shoppers' cars with the shopping on the roof in the traffic, trains of trolleys
// across the road. Built like every other roadside: code-made, vertex-coloured, outlined; no words, no brand.

import * as THREE from 'three';
import { Prng } from '../../sim/rng';
import type { Chunks, Placed } from '../chunks';
import type { Rig } from '../moverModels';
import { ball, box, cyl } from '../markShapes';
import { CAR_INK, PAINT, cbox, chassis, saloon } from '../props';
import { toWorld, yawAt } from '../road';
import { Kit, cached, kitMaterial, paintedMaterial } from '../toon';
import { groundAt } from '../track';
import type { Dress, ZonePack } from './pack';

const RED = 0xe0392e;
const WHITE = 0xf4f0e6;
const DARK = 0x2c2e36;
const STEEL = 0x9aa4ae;
const GREEN = 0x37a052;
const YELLOW = 0xf6c62e;
const GLASS = 0x7fa8c8;
/** A pane lying flat, face up. */
const flat = (w: number, d: number) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
const PAINTS = [0xd8432f, 0x2f78c4, 0xe9e6dc, 0x3f4a58, 0xe8a92c, 0x4aa06a, 0x9aa3ad, 0x8a4fa0, 0xc96f3a, 0x59b4c8];

/** A trolley's outline in flat bars, `s` tall, on the z = 0 plane: the shop's sign, and the pylon's. */
function mark(k: Kit, x: number, y: number, z: number, s: number, c: number): Kit {
  const bar = (px: number, py: number, w: number, h: number, r = 0) =>
    k.add(box(w * s, h * s, 0.12), c, { at: [x + px * s, y + py * s, z], rot: [0, 0, r], ink: false });
  bar(-0.62, 0.42, 0.3, 0.1);
  bar(-0.42, 0.06, 0.1, 0.8, 0.25);
  for (const [h, w] of [
    [0.3, 1.05],
    [0.1, 0.92],
    [-0.1, 0.8],
  ])
    bar(0.1, h, w, 0.09);
  bar(0.08, -0.32, 0.8, 0.09);
  for (const w of [-0.2, 0.36])
    k.add(cyl(0.11 * s, 0.11 * s, 0.12, 8).rotateX(Math.PI / 2), c, {
      at: [x + w * s, y - 0.5 * s, z],
      ink: false,
    });
  return k;
}

/** The supermarket, its glass front to the road (+z): 60 m long, a red band along the top, a porch, the sign over it. */
function mart(): THREE.BufferGeometry {
  const k = new Kit(0.16)
    .add(box(60, 9.6, 20), 0xe9e2d2, { at: [0, 4.3, 0] })
    .add(box(60.6, 1.9, 20.6), RED, { at: [0, 8.6, 0] })
    .add(box(60.7, 0.4, 20.7), WHITE, { at: [0, 7.5, 0], ink: false })
    // the front's gable and its board
    .add(box(20, 6.4, 2), WHITE, { at: [0, 9.6, 10] })
    .add(box(18.8, 5.2, 0.3), GREEN, { at: [0, 9.7, 11], ink: false })
    .add(box(22, 0.7, 5), RED, { at: [0, 5.7, 12.4] })
    .add(box(60.2, 0.9, 1), 0x8d9197, { at: [0, 0.2, 10.4], ink: false });
  mark(k, 0, 9.8, 11.25, 4.4, WHITE);
  for (const x of [-10.2, 10.2]) k.add(cyl(0.28, 0.28, 5.6, 8), WHITE, { at: [x, 2.8, 14.4] });
  for (let i = 0; i < 9; i++)
    k.add(box(5.4, 4.2, 0.3), i % 4 ? GLASS : 0x5f86a4, { at: [-24 + i * 6, 2.8, 10.05], ink: i % 2 === 0 });
  // posters in the end windows, the plant on the roof, crates by the door
  for (const [x, c] of [
    [-24, YELLOW],
    [-18, RED],
    [18, GREEN],
    [24, YELLOW],
  ])
    k.add(box(2.6, 3, 0.1), c, { at: [x, 2.9, 10.3], ink: false }).add(ball(0.75, 8, 5), WHITE, {
      at: [x, 3.1, 10.32],
      scale: [1, 1, 0.1],
      ink: false,
    });
  for (const [x, w] of [
    [-20, 5],
    [-11, 3.4],
    [19, 6],
  ])
    k.add(box(w, 2, 4), STEEL, { at: [x, 10.4, -3] });
  for (let i = 0; i < 4; i++)
    k.add(box(1.7, 1, 1.3), [0xd8632c, GREEN, YELLOW, 0xc8344a][i], { at: [12.6 + i * 2.1, 1, 12] });
  return k.build();
}

/** The shop open late: the windows and the sign. */
function martGlow(): THREE.BufferGeometry {
  const k = new Kit(0);
  for (let i = 0; i < 9; i++) if (i % 8) k.add(box(4.9, 1.1, 0.1), 0xfff0be, { at: [-24 + i * 6, 4.2, 10.28] });
  k.add(box(5, 3.6, 0.1), 0xffe6a0, { at: [0, 2.5, 10.3] }).add(box(19, 0.18, 0.2), 0xfff6d8, { at: [0, 12.4, 11.2] });
  return k.add(box(19, 0.18, 0.2), 0xfff6d8, { at: [0, 7, 11.2] }).build();
}

/** The price sign on its two posts, bars where the prices are; the shop's cube turns over it (turning). */
function pylon(): THREE.BufferGeometry {
  const k = new Kit(0.12);
  for (const x of [-1.7, 1.7]) k.add(box(0.6, 13, 0.6), STEEL, { at: [x, 6.3, 0] });
  k.add(box(5.4, 7, 0.8), RED, { at: [0, 8.6, 0] }).add(cyl(0.25, 0.25, 2.4, 6), DARK, { at: [0, 13, 0] });
  for (const z of [-0.45, 0.45])
    [YELLOW, WHITE, GREEN].forEach((c, i) => {
      k.add(box(4.6, 1.5, 0.08), WHITE, { at: [0, 10.8 - i * 2.1, z], ink: false })
        .add(box(1.5, 1.1, 0.12), c === WHITE ? 0x2f78c4 : c, { at: [-1.3, 10.8 - i * 2.1, z], ink: false })
        .add(box(1.9 - i * 0.3, 0.5, 0.12), DARK, { at: [0.9, 10.8 - i * 2.1, z], ink: false });
    });
  return k.build();
}

/** The sign's cube, turning once in 9 s. */
const turning: Rig = {
  n: 1,
  cy: 15.6,
  r: 3,
  geo: () =>
    cached('mover:cube', () => {
      const k = new Kit(0.1).add(box(3.2, 3.2, 3.2), YELLOW);
      for (let i = 0; i < 4; i++) {
        const f = new Kit(0);
        mark(f, 0, 0.1, 1.64, 2.2, RED);
        k.add(f.build().rotateY((i * Math.PI) / 2), -1, { ink: false });
      }
      return k.build();
    }),
  pose: (t, _i, phase, out) => void out.makeRotationY((t / 9 + phase) * Math.PI * 2).setPosition(0, 15.7, 0),
};

/** A car park's lamp: a tall post on a painted foot, two heads. */
function lamp(): THREE.BufferGeometry {
  return new Kit(0.07)
    .add(cyl(0.45, 0.5, 1, 8), YELLOW, { at: [0, 0.4, 0] })
    .add(cyl(0.46, 0.5, 0.3, 8), DARK, { at: [0, 0.5, 0], ink: false })
    .add(cyl(0.1, 0.16, 9.4, 6), STEEL, { at: [0, 5.3, 0] })
    .add(box(4, 0.14, 0.14), STEEL, { at: [0, 9.9, 0], ink: false })
    .add(box(1.3, 0.26, 0.6), DARK, { at: [-1.9, 9.95, 0] })
    .add(box(1.3, 0.26, 0.6), DARK, { at: [1.9, 9.95, 0] })
    .build();
}
const lampGlow = () =>
  new Kit(0)
    .add(box(1.1, 0.1, 0.5), 0xfff3c8, { at: [-1.9, 9.76, 0] })
    .add(box(1.1, 0.1, 0.5), 0xfff3c8, { at: [1.9, 9.76, 0] })
    .build();

/** One shopping trolley, front +z, into `k` at (x, z), turned `yaw`. */
function trolley(k: Kit, x = 0, z = 0): Kit {
  const wire = 0xd2dae2;
  // the basket: a floor and four walls of bars, wider and higher at the handle
  k.add(cbox(0.62, 0.05, 1.0, 0.02), wire, { at: [x, 0.52, z + 0.06] });
  for (const s of [-1, 1]) {
    for (const [y, w] of [
      [0.68, 1.06],
      [0.82, 1.12],
      [0.97, 1.2],
    ])
      k.add(box(0.035, 0.045, w), wire, { at: [x + s * (0.28 + (y - 0.5) * 0.12), y, z + 0.04], ink: y > 0.9 });
    for (const d of [-0.45, -0.1, 0.25, 0.58])
      k.add(box(0.03, 0.5, 0.03), wire, { at: [x + s * 0.31, 0.75, z + d], ink: false });
    k.add(box(0.05, 0.62, 0.05), STEEL, { at: [x + s * 0.27, 0.3, z - 0.42], rot: [-0.15, 0, 0], ink: false })
      .add(box(0.05, 0.05, 1.05), STEEL, { at: [x + s * 0.25, 0.17, z + 0.05], ink: false })
      .add(box(0.05, 0.28, 0.05), wire, { at: [x + s * 0.32, 1.05, z - 0.62], rot: [-0.5, 0, 0], ink: false });
    for (const d of [-0.42, 0.52])
      k.add(cyl(0.085, 0.085, 0.06, 8).rotateZ(Math.PI / 2), DARK, { at: [x + s * 0.25, 0.085, z + d], ink: false });
  }
  for (const y of [0.68, 0.82, 0.97]) k.add(box(0.66, 0.045, 0.035), wire, { at: [x, y, z + 0.63], ink: y > 0.9 });
  for (const s of [-0.16, 0, 0.16]) k.add(box(0.03, 0.5, 0.03), wire, { at: [x + s, 0.75, z + 0.63], ink: false });
  return k.add(cyl(0.05, 0.05, 0.74, 6).rotateZ(Math.PI / 2), RED, { at: [x, 1.17, z - 0.7] });
}

/** One seen from across the car park, front +z: a wire basket of flat panes, a frame, a handle. */
function nested(k: Kit, x = 0, z = 0): Kit {
  const pane = (w: number, h: number, px: number, y: number, pz: number, yaw: number, c = 0xd2dae2) => {
    for (const r of [yaw, yaw + Math.PI])
      k.add(new THREE.PlaneGeometry(w, h).rotateY(r), c, { at: [x + px, y, z + pz], ink: false });
  };
  // each wall two bars with the gap between them, so it reads as wire
  for (const [y, h] of [
    [0.62, 0.14],
    [0.93, 0.12],
  ]) {
    for (const s of [-1, 1]) pane(1.15, h, s * 0.31, y, 0.04, Math.PI / 2);
    pane(0.62, h, 0, y, 0.62, 0);
  }
  for (const s of [-1, 1]) {
    pane(0.06, 0.95, s * 0.29, 0.55, -0.5, Math.PI / 2, STEEL);
    pane(1.05, 0.14, s * 0.26, 0.1, 0.05, Math.PI / 2, DARK);
  }
  return k
    .add(flat(0.62, 1.1), STEEL, { at: [x, 0.53, z + 0.05], ink: false })
    .add(box(0.72, 0.09, 0.09), RED, { at: [x, 1.15, z - 0.62], ink: false });
}

/** The one that crosses the road: a trolley with the week's shopping in it. */
function cart(): THREE.BufferGeometry {
  return cached('trolley', () =>
    trolley(new Kit(0.025))
      .add(cbox(0.3, 0.42, 0.24, 0.03), 0xc99a5c, { at: [-0.12, 0.78, 0.3], rot: [0, 0.3, 0.05] })
      .add(cbox(0.26, 0.34, 0.26, 0.03), RED, { at: [0.15, 0.74, 0.05], rot: [0, -0.2, 0] })
      .add(ball(0.13), GREEN, { at: [0.13, 0.98, 0.34] })
      .add(cyl(0.05, 0.05, 0.6, 6), 0xe0b060, { at: [-0.16, 1.0, 0.0], rot: [0.5, 0, 0.3] })
      .build(),
  );
}

/** A trolley shelter: a hooped roof on hoops, a train of trolleys pushed in, open to the road (+z). */
function shelter(): THREE.BufferGeometry {
  const k = new Kit(0.045);
  for (const z of [-1.7, 0, 1.7])
    for (const s of [-1, 1]) k.add(box(0.09, 2.1, 0.09), GREEN, { at: [s * 1.25, 1.02, z], ink: false });
  // the roof: five flat panes round the hoop
  for (let i = 0; i < 5; i++) {
    const a = ((i - 2) * Math.PI) / 5.4;
    k.add(box(0.76, 0.07, 4), i % 2 ? 0xa8d4e4 : 0xc4e6ef, {
      at: [Math.sin(a) * 1.26, 1.9 + Math.cos(a) * 0.95, 0],
      rot: [0, 0, -a],
    });
  }
  for (const s of [-1, 1])
    for (const y of [0.45, 0.95]) k.add(box(0.06, 0.07, 3.5), STEEL, { at: [s * 1.25, y, 0], ink: false });
  const t = new Kit(0);
  for (const x of [-0.55, 0.55]) for (let i = 0; i < 3; i++) nested(t, x, 0.9 - i * 0.62);
  return k
    .add(t.build(), -1, { ink: false })
    .add(box(1.5, 0.6, 0.08), WHITE, { at: [0, 2.35, 2.02] })
    .build();
}

const BIT = 1.5;
const joint = new THREE.Matrix4();
/** The wind dancer: a fan on the ground; the tube over it whips about in three pieces, arms on the top one. */
function dancer(): THREE.BufferGeometry {
  return new Kit(0.05)
    .add(box(1.1, 0.7, 1.1), DARK, { at: [0, 0.3, 0] })
    .add(cyl(0.42, 0.46, 0.25, 10), YELLOW, { at: [0, 0.72, 0] })
    .build();
}
const flail: Rig = {
  n: 3,
  cy: 3,
  r: 4.4,
  geo: () =>
    cached('mover:dancer', () =>
      new Kit(0.05)
        .add(cyl(0.36, 0.38, BIT * 1.12, 9), RED, { at: [0, BIT / 2, 0] })
        .add(cyl(0.39, 0.39, 0.22, 9), YELLOW, { at: [0, BIT * 0.98, 0], ink: false })
        // each piece has the same model, so each has the arms: three pairs, all waving
        .add(box(1.5, 0.2, 0.2), RED, { at: [0, BIT * 0.72, 0], rot: [0, 0, 0.35] })
        .add(ball(0.11), WHITE, { at: [-0.15, BIT * 0.62, 0.35], ink: false })
        .add(ball(0.11), WHITE, { at: [0.15, BIT * 0.62, 0.35], ink: false })
        .build(),
    ),
  pose(t, i, phase, out) {
    out.makeTranslation(0, 0.8, 0);
    for (let j = 0; j <= i; j++) {
      const w = t * (4.2 + phase) + phase * 20 - j * 1.1;
      const a = (0.14 + j * 0.2) * Math.sin(w) + 0.1 * j * Math.sin(w * 2.3);
      if (j) out.multiply(joint.makeTranslation(0, BIT, 0));
      out.multiply(joint.makeRotationZ(a)).multiply(joint.makeRotationX(a * 0.5 * Math.cos(t * 1.7 + j)));
    }
  },
};

/** Shoppers' cars: boxes and a rolled carpet on the roof; a taxi. */
const cars = {
  0: () =>
    saloon(3.8, 2.0, -0.45, 0.58)
      .add(cbox(0.9, 0.42, 0.8, 0.04), 0xc0904e, { at: [-0.22, 1.9, -0.7], rot: [0, 0.12, 0] })
      .add(cbox(0.6, 0.34, 0.6, 0.04), RED, { at: [0.4, 1.86, -0.1], rot: [0, -0.2, 0] })
      .add(cyl(0.15, 0.15, 1.9, 8).rotateX(Math.PI / 2), GREEN, { at: [-0.5, 1.84, 0.1] })
      .add(cbox(0.42, 0.3, 0.42, 0.04), 0xd8b070, { at: [-0.18, 2.24, -0.72] }),
  1: () => {
    const k = saloon(4.4, 2.0, -0.15).add(cbox(0.66, 0.2, 0.26, 0.05), YELLOW, { at: [0, 1.74, -0.1] });
    for (const s of [-1, 1])
      for (let i = 0; i < 8; i++)
        k.add(box(0.02, 0.12, 0.24), i % 2 ? DARK : WHITE, { at: [s * 0.868, 0.86, -1.68 + i * 0.48], ink: false });
    return k;
  },
  2: () => {
    // the shop's own delivery van, a melon on the back door
    const k = chassis(
      new Kit(CAR_INK)
        .add(cbox(1.8, 1.7, 2.9, 0.12), WHITE, { at: [0, 1.4, -0.7] })
        .add(cbox(1.72, 1.0, 1.3, 0.16), 0xffffff, { at: [0, 0.95, 1.4], ...PAINT })
        .add(cbox(1.6, 0.6, 0.5, 0.1), GLASS, { at: [0, 1.5, 1.15], rot: [-0.4, 0, 0] })
        .add(cbox(1.83, 0.3, 2.92, 0.04), 0xffffff, { at: [0, 0.95, -0.7], ink: false, ...PAINT })
        .add(cbox(0.05, 1.4, 0.04, 0.01), DARK, { at: [0, 1.4, -2.17], ink: false }),
      4.3,
    );
    return mark(k, 0, 1.62, -2.2, 0.9, GREEN);
  },
};

/** A parked car, drawn by the hundred: a body, a cabin and four wheels, nose to +z. */
function parked(): THREE.BufferGeometry {
  return cached('parked', () => {
    const k = new Kit(0.05)
      .add(box(1.74, 0.66, 4.1), 0xffffff, { at: [0, 0.74, 0], ...PAINT })
      .add(new THREE.CylinderGeometry(1.02, 1.24, 0.56, 4, 1, true).rotateY(Math.PI / 4), GLASS, {
        at: [0, 1.32, -0.2],
        scale: [0.98, 1, 1.35],
      })
      .add(flat(1.4, 1.9), 0xffffff, { at: [0, 1.605, -0.2], ink: false, ...PAINT });
    // a pair of wheels is one box right across, hidden under the body between them
    for (const z of [-1.25, 1.25]) k.add(box(1.86, 0.62, 0.62), DARK, { at: [0, 0.32, z], ink: false });
    // the lamps: one strip across each end
    return k
      .add(new THREE.PlaneGeometry(1.5, 0.15), 0xfff2c0, { at: [0, 0.86, 2.06], ink: false })
      .add(new THREE.PlaneGeometry(1.5, 0.15).rotateY(Math.PI), 0xff4a36, { at: [0, 0.86, -2.06], ink: false })
      .build();
  });
}

const BAY = 2.9;
/** The rows of bays, m out from the road's middle to each row's centre, and how full each is. */
const ROWS: [number, number][] = [
  [20.6, 0.6],
  [31, 0.55],
  [36.2, 0.28],
];
const DEEP = 5;

/** One bay's painted line, across the row (x). */
const line = () => cached('bay', () => new Kit(0).add(flat(DEEP, 0.14), 0xf2f0e6).build());
/** The planted island at a row's end, a trolley left against it. */
function island(): THREE.BufferGeometry {
  return cached('island', () =>
    nested(new Kit(0.05), 2.1, 1.9)
      .add(box(DEEP, 0.34, 2.3), 0xc9c6ba, { at: [0, 0.08, 0] })
      .add(box(DEEP - 0.5, 0.1, 1.8), 0x6f9a4c, { at: [0, 0.25, 0], ink: false })
      .add(cyl(0.12, 0.16, 1.9, 5), 0x6e4c34, { at: [0, 1.1, 0], ink: false })
      .add(ball(1.15, 6, 4), 0x4f9f48, { at: [0, 2.9, 0], scale: [1, 1.15, 1] })
      .add(ball(0.5, 5, 3), 0x62aa44, { at: [-1.6, 0.55, 0], ink: false })
      .add(ball(0.42, 5, 3), 0x4c9a48, { at: [1.65, 0.5, 0.2], ink: false })
      .build(),
  );
}

const o = new THREE.Object3D();
function stand(x: number, z: number, y: number, yaw: number): THREE.Matrix4 {
  toWorld(x, 0, z, o.position);
  o.position.y = groundAt(x, z) + y;
  o.rotation.set(0, yawAt(z) + yaw, 0);
  o.updateMatrix();
  return o.matrix.clone();
}

function dress(C: Chunks, { seed, length, free }: Dress): void {
  const rnd = new Prng(seed * 59 + 7);
  const far = length + 260;
  const lots: Placed[] = [];
  const lines: Placed[] = [];
  const isles: Placed[] = [];
  for (const side of [-1, 1])
    for (const [x, full] of ROWS) {
      const out = side * x;
      let n = rnd.int(14);
      for (let z = -20; z < far; z += BAY) {
        const ok = free(out, z, 2.8);
        n++;
        if (n % 17 === 0) {
          if (ok) isles.push({ z, m: stand(out, z, 0, rnd.int(2) * Math.PI) });
          continue;
        }
        if (free(out, z - BAY / 2, 2.4)) lines.push({ z, m: stand(out, z - BAY / 2, 0.05, 0) });
        // parked in, or backed in, never quite straight
        const nose = (rnd.float() < 0.65 ? 1 : -1) * (Math.PI / 2);
        const yaw = nose + (rnd.float() - 0.5) * 0.09;
        if (rnd.float() < full && ok)
          lots.push({
            z,
            m: stand(out + (rnd.float() - 0.5) * 0.5, z, 0, yaw),
            c: new THREE.Color(PAINTS[rnd.int(PAINTS.length)]),
          });
      }
    }
  C.sliced(line(), kitMaterial(), lines);
  C.sliced(parked(), paintedMaterial(), lots);
  C.sliced(island(), kitMaterial(), isles);
}

export const lot: ZonePack = {
  key: 'lot',
  cars,
  rules: {
    mart: { every: 330, x: [60, 64], r: 13, upright: true, s: [1, 1.05], facing: 'road' },
    pylon: { every: 260, x: [43.5, 45], r: 2.6, upright: true, s: [1, 1.1], facing: 'front' },
    lamp: { every: 34, x: [25.8, 25.8], r: 0.6, upright: true, s: [1, 1], facing: 'road', small: true },
    shelter: { every: 85, x: [15.6, 16], r: 2.1, upright: true, s: [1, 1], facing: 'road', small: true },
    dancer: { every: 150, x: [15.4, 16.4], r: 1.2, upright: true, s: [0.95, 1.2], facing: 'front', small: true },
  },
  models: { mart, pylon, lamp, shelter, dancer },
  glow: { mart: martGlow, lamp: lampGlow },
  rigs: { pylon: turning, dancer: flail },
  hazard: cart,
  bare: (x) => Math.abs(x) > 14.6,
  dress,
};
