// The airfield (G18b, licence class A's road): the road runs down between two taxiways. Airliners parked nose out,
// round-roofed hangars with their doors open, control towers with the radar going round, windsocks; light aircraft,
// steps and luggage left about on the taxiways, blue lamps along the grass. A follow-me car, a fuel bowser and
// somebody's holiday on a roof rack in the traffic, baggage trains across the road. Built like every other
// roadside: code-made, vertex-coloured, outlined; no words and nobody's livery.

import * as THREE from 'three';
import { Prng } from '../../sim/rng';
import type { Chunks, Placed } from '../chunks';
import type { Rig } from '../moverModels';
import { ball, box, cyl, dummy, prism } from '../markShapes';
import { CAR_INK, PAINT, cbox, chassis, saloon } from '../props';
import { Kit, cached, paintedMaterial, toonMaterial } from '../toon';
import { lay } from './lay';
import type { Dress, ZonePack } from './pack';

const RED = 0xd8402f;
const WHITE = 0xf4f1e8;
const DARK = 0x2c2e36;
const STEEL = 0x98a2ad;
const YELLOW = 0xf6c62e;
const BLUE = 0x2f78c4;
const GLASS = 0x7fa8c8;
/** Suitcases, and the light aircraft's stripes. */
const CASES = [0xc8452e, 0x2f6fae, 0x3c8f5a, 0xe0a030, 0x7c4a8c, 0x8a5a34];

/** A cylinder lying along x. */
const tube = (a: number, b: number, len: number, seg = 10) => cyl(a, b, len, seg).rotateZ(Math.PI / 2);

/** An airliner side on, nose to +x, 38 m long: its wings on the ground's side of the fuselage. */
function jet(): THREE.BufferGeometry {
  const k = new Kit(0.13)
    .add(tube(2.1, 2.1, 25, 12), WHITE, { at: [0, 5, 0] })
    .add(ball(2.1, 12, 8), WHITE, { at: [12.5, 5, 0], scale: [1.7, 1, 1] })
    .add(tube(2.1, 0.5, 9.5, 12), RED, { at: [-17.2, 5.5, 0], rot: [0, 0, -0.1] })
    .add(box(27, 0.5, 4.3), RED, { at: [-0.6, 4.35, 0], ink: false })
    // the fin, raked back, and the tailplane
    .add(box(5, 7.4, 0.5), RED, { at: [-19.3, 10, 0], rot: [0, 0, 0.42] })
    .add(box(1.6, 7.3, 0.54), WHITE, { at: [-18.2, 10.2, 0], rot: [0, 0, 0.42], ink: false })
    // the cockpit's windows
    .add(box(1.5, 0.75, 3.1), DARK, { at: [14.5, 5.8, 0], ink: false })
    .add(box(1.3, 2.3, 4.26), STEEL, { at: [9.6, 5.1, 0], ink: false });
  for (let i = 0; i < 12; i++) k.add(box(0.75, 0.75, 4.24), DARK, { at: [7.6 - i * 1.5, 5.9, 0], ink: false });
  for (const s of [-1, 1]) {
    k.add(box(4.6, 0.45, 15.5), 0xdcdfe2, { at: [-3.4, 4.1, s * 8.6], rot: [-s * 0.08, -s * 0.42, 0] })
      .add(box(1.6, 1.7, 0.3), RED, { at: [-6.9, 5.4, s * 15.9], rot: [0, 0, 0.3] })
      .add(box(2.6, 0.3, 6), 0xdcdfe2, { at: [-20.4, 6.6, s * 3.2], rot: [0, -s * 0.42, 0] })
      .add(tube(1.15, 0.85, 4, 10), STEEL, { at: [0.6, 2.7, s * 6.4] })
      .add(tube(0.85, 0.85, 0.2, 10), DARK, { at: [2.65, 2.7, s * 6.4], ink: false })
      .add(box(0.4, 2.6, 0.4), STEEL, { at: [-3, 1.9, s * 2.2], ink: false })
      .add(cyl(0.75, 0.75, 0.9, 10).rotateX(Math.PI / 2), DARK, { at: [-3, 0.75, s * 2.2] });
  }
  return k
    .add(box(0.35, 2.6, 0.35), STEEL, { at: [10.6, 1.9, 0], ink: false })
    .add(cyl(0.6, 0.6, 0.7, 10).rotateX(Math.PI / 2), DARK, { at: [10.6, 0.6, 0] })
    .decal(1.5, YELLOW, { at: [-20.2, 11.2, 0.3], rot: [0, 0, 0.42] })
    .decal(1.5, YELLOW, { at: [-20.2, 11.2, -0.3], rot: [0, Math.PI, -0.42] })
    .build();
}
/** Its cabin lit, the lamps at its wingtips. */
function jetGlow(): THREE.BufferGeometry {
  const k = new Kit(0);
  for (let i = 0; i < 12; i++) if (i % 5 !== 3) k.add(box(0.7, 0.7, 4.3), 0xffedb0, { at: [7.6 - i * 1.5, 5.9, 0] });
  return k
    .add(ball(0.32, 6, 4), 0xff4a36, { at: [-6.4, 4.9, 15.9] })
    .add(ball(0.32, 6, 4), 0x48e070, { at: [-6.4, 4.9, -15.9] })
    .build();
}

/** The control tower: a tapering shaft, banded, the glass room on top of it. The radar turns over that (radar). */
function tower(): THREE.BufferGeometry {
  const k = new Kit(0.13)
    .add(box(9, 4, 7), 0xd9d6cc, { at: [0, 1.9, 0] })
    .add(box(9.2, 0.5, 7.2), RED, { at: [0, 4, 0], ink: false })
    .add(cyl(1.9, 2.7, 17, 8), WHITE, { at: [0, 11.6, 0] })
    .add(cyl(4.2, 2.6, 1.8, 8), STEEL, { at: [0, 20.6, 0] })
    .add(cyl(4.7, 3.9, 3, 8), GLASS, { at: [0, 23, 0] })
    .add(cyl(4.4, 5.1, 0.7, 8), RED, { at: [0, 24.8, 0] })
    .add(cyl(0.3, 0.3, 1.6, 6), DARK, { at: [0, 25.9, 0], ink: false })
    .add(box(3, 2.6, 0.2), DARK, { at: [0, 1.3, 3.5], ink: false });
  for (const y of [8, 13])
    k.add(cyl(2.36 - (y - 8) * 0.05, 2.5 - (y - 8) * 0.05, 1.4, 8), RED, { at: [0, y, 0], ink: false });
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4;
    k.add(box(0.22, 3, 0.22), WHITE, {
      at: [Math.sin(a) * 4.32, 23, Math.cos(a) * 4.32],
      rot: [0.26, a, 0],
      ink: false,
    });
  }
  return k.build();
}
const towerGlow = () =>
  new Kit(0)
    .add(cyl(4.55, 4.05, 1.5, 8), 0xfff0be, { at: [0, 22.9, 0] })
    .add(ball(0.4, 6, 4), 0xff4a36, { at: [3.6, 25.4, 0] })
    .build();

/** The radar's bowl, once round in 5 s. */
const radar: Rig = {
  n: 1,
  cy: 27,
  r: 3.4,
  geo: () =>
    cached('mover:radar', () => {
      const k = new Kit(0.09).add(box(0.4, 1, 0.4), DARK, { at: [0, -0.4, 0] });
      for (let i = -2; i <= 2; i++)
        k.add(box(1.16, 1.7 - Math.abs(i) * 0.25, 0.16), i % 2 ? WHITE : YELLOW, {
          at: [i * 1.1, 0.7, 0.16 * i * i - 0.3],
          rot: [-0.12, -i * 0.28, 0],
        });
      return k.add(box(0.12, 0.12, 1.6), DARK, { at: [0, 0.6, 0.6], ink: false }).build();
    }),
  pose: (t, _i, phase, out) => void out.makeRotationY((t / 5 + phase) * Math.PI * 2).setPosition(0, 26.9, 0),
};

/** A hangar, its mouth to the road (+z): a round roof in ribs, doors slid back, an old biplane's nose inside. */
function hangar(): THREE.BufferGeometry {
  const half = (r: number, len: number) =>
    new THREE.CylinderGeometry(r, r, len, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
  const k = new Kit(0.15)
    .add(half(12, 24), 0xb9c4cc, { at: [0, 0, -4], scale: [1, 0.86, 1] })
    .add(half(10.6, 0.3), DARK, { at: [0, 0, 8.1], scale: [1, 0.84, 1], ink: false });
  for (const z of [-13, -7, -1, 5])
    k.add(half(12.2, 1.1), 0x8f9ca8, { at: [0, 0, z], scale: [1, 0.86, 1], ink: false });
  for (const s of [-1, 1]) {
    k.add(box(3.6, 7.6, 0.5), RED, { at: [s * 10.2, 3.6, 8.8] }).add(box(3.7, 1.1, 0.54), WHITE, {
      at: [s * 10.2, 4.6, 8.8],
      ink: false,
    });
    // the biplane: two wings, struts, wheels
    k.add(box(0.2, 2.2, 0.2), DARK, { at: [s * 3.4, 3.1, 9.4], ink: false }).add(
      cyl(0.6, 0.6, 0.4, 9).rotateZ(Math.PI / 2),
      DARK,
      { at: [s * 1, 0.6, 9.6] },
    );
  }
  return k
    .add(box(10.4, 0.24, 1.7), YELLOW, { at: [0, 4.2, 9.3] })
    .add(box(9.6, 0.24, 1.7), YELLOW, { at: [0, 2, 9.3] })
    .add(cyl(0.9, 0.75, 3.4, 9).rotateX(Math.PI / 2), RED, { at: [0, 2.5, 10] })
    .add(box(0.24, 3.6, 0.12), 0x8a5a34, { at: [0, 2.5, 11.9], rot: [0, 0, 0.7] })
    .add(ball(0.32, 6, 4), YELLOW, { at: [0, 2.5, 11.95], ink: false })
    .decal(1.7, YELLOW, { at: [0, 9.9, 8.35] })
    .build();
}
const hangarGlow = () =>
  new Kit(0)
    .add(box(13, 0.3, 0.3), 0xfff0be, { at: [0, 7.4, 8.5] })
    .add(box(2, 0.2, 0.6), 0xfff6d8, { at: [0, 8, 8.9] })
    .build();

/** The windsock's mast; the sock on it is in three pieces, each swinging a little later (sway). */
function sock(): THREE.BufferGeometry {
  const k = new Kit(0.05);
  for (let i = 0; i < 5; i++)
    k.add(cyl(0.11, 0.11, 1.3, 6), i % 2 ? WHITE : RED, { at: [0, 0.6 + i * 1.28, 0], ink: false });
  return k
    .add(cyl(0.2, 0.55, 0.4, 8), YELLOW, { at: [0, 0.2, 0] })
    .add(ball(0.18, 6, 4), DARK, { at: [0, 6.5, 0], ink: false })
    .add(cyl(0.13, 0.13, 6.4, 6), DARK, { at: [0, 3.2, 0], scale: [0.6, 1, 0.6] })
    .build();
}
const BIT = 1.05;
const joint = new THREE.Matrix4();
const sway: Rig = {
  n: 3,
  cy: 6,
  r: 4,
  geo: () =>
    cached('mover:sock', () =>
      new Kit(0.05)
        .add(tube(0.36, 0.44, BIT * 1.06, 9), 0xf07a28, { at: [BIT / 2, 0, 0] })
        .add(tube(0.42, 0.45, BIT * 0.4, 9), WHITE, { at: [BIT * 0.26, 0, 0], ink: false })
        .build(),
    ),
  pose(t, i, phase, out) {
    out.makeRotationY(0.5 * Math.sin(t * 0.5 + phase * 9)).setPosition(0, 6.2, 0);
    let s = 1;
    for (let j = 0; j <= i; j++) {
      if (j) out.multiply(joint.makeTranslation(BIT * s, 0, 0));
      const w = t * 5 + phase * 20 - j * 1.2;
      out.multiply(joint.makeRotationZ(-0.1 - j * 0.09 + 0.12 * Math.sin(w)));
      if (j) out.multiply(joint.makeScale(0.82, 0.82, 0.82));
      if (j) s *= 0.82;
    }
  },
};

/** A suitcase into `k`: its body, the strap round it, the handle. */
const bag = (k: Kit, at: [number, number, number], c: number, w = 0.5, h = 0.34, d = 0.7, yaw = 0) =>
  k
    .add(cbox(w, h, d, 0.05), c, { at, rot: [0, yaw, 0] })
    .add(box(w * 1.03, h * 1.03, 0.08), 0xe8d8b0, { at, rot: [0, yaw, 0], ink: false });
const wheels = (k: Kit, x: number, zs: number[], r = 0.2) => {
  for (const z of zs)
    for (const s of [-1, 1]) k.add(cyl(r, r, 0.16, 9).rotateZ(Math.PI / 2), DARK, { at: [s * x, r, z] });
  return k;
};

/** The baggage train that crosses the road, front +z: part 0 the tug and its driver, the rest a loaded cart. */
function train(part = 0): THREE.BufferGeometry {
  if (part === 0)
    return cached('tug', () => {
      const k = wheels(new Kit(0.035), 0.62, [-0.6, 0.62], 0.27)
        .add(cbox(1.3, 0.46, 2.0, 0.08), YELLOW, { at: [0, 0.52, 0] })
        .add(cbox(1.2, 0.34, 0.86, 0.08), YELLOW, { at: [0, 0.9, 0.5] })
        .add(box(1.34, 0.14, 2.03), DARK, { at: [0, 0.38, 0], ink: false })
        .add(box(0.7, 0.4, 0.1), DARK, { at: [0, 0.98, -0.72] })
        .add(box(0.05, 0.42, 0.05), DARK, { at: [0, 1.18, 0.12], rot: [-0.5, 0, 0], ink: false })
        .add(ball(0.13, 7, 5), 0xff8a1e, { at: [0.42, 1.14, 0.7] });
      for (const s of [-1, 1]) k.add(box(0.22, 0.14, 0.04), 0xfff2c0, { at: [s * 0.42, 0.88, 0.94], ink: false });
      return dummy(k, [0, 0.72, -0.42], 'sit', BLUE, 0.9).build();
    });
  return cached('baggage', () => {
    const k = wheels(new Kit(0.035), 0.55, [-0.55, 0.55])
      .add(cbox(1.35, 0.12, 1.85, 0.04), STEEL, { at: [0, 0.45, 0] })
      .add(box(0.08, 0.08, 0.6), DARK, { at: [0, 0.4, 1.15], ink: false })
      .add(box(1.3, 0.75, 0.06), STEEL, { at: [0, 0.85, -0.9] });
    bag(k, [-0.34, 0.68, 0.42], CASES[0], 0.56, 0.36, 0.8);
    bag(k, [0.32, 0.68, 0.36], CASES[1], 0.52, 0.36, 0.86, 0.1);
    bag(k, [-0.3, 0.68, -0.44], CASES[2], 0.56, 0.36, 0.72, -0.1);
    bag(k, [0.34, 0.72, -0.44], CASES[3], 0.5, 0.44, 0.74);
    bag(k, [-0.12, 1.02, 0.36], CASES[5], 0.6, 0.32, 0.74, 0.5);
    bag(k, [0.12, 1.04, -0.42], CASES[4], 0.62, 0.3, 0.7, -0.35);
    return bag(k, [0.05, 1.32, -0.06], CASES[0], 0.5, 0.3, 0.6, 1.1).build();
  });
}

const cars = {
  // off on holiday: cases and a rolled umbrella on the roof rack
  0: () => {
    const k = saloon(3.8, 2.0, -0.45, 0.58);
    bag(k, [-0.34, 1.86, -0.8], CASES[3], 0.6, 0.36, 0.8, 0.08);
    bag(k, [0.36, 1.84, -0.3], CASES[1], 0.56, 0.32, 0.9);
    bag(k, [-0.02, 2.16, -0.7], CASES[0], 0.62, 0.28, 0.66, -0.4);
    return k.add(cyl(0.09, 0.03, 1.7, 7).rotateX(Math.PI / 2), 0xe8584a, { at: [-0.68, 1.8, 0.1] });
  },
  // the follow-me car: a yellow board on the roof, black chequers all round
  1: () => {
    const k = saloon(4.4, 2.0, -0.15).add(cbox(1.5, 0.7, 0.14, 0.04), YELLOW, { at: [0, 2.05, -0.9] });
    for (let i = 0; i < 10; i += 2)
      k.add(box(0.28, 0.33, 0.16), DARK, { at: [-0.58 + (i % 5) * 0.29, i < 5 ? 2.2 : 1.88, -0.9], ink: false });
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++)
        k.add(box(0.02, 0.24, 0.3), i % 2 ? DARK : YELLOW, { at: [s * 0.868, 0.78, -0.95 + i * 0.3], ink: false });
    return k.add(ball(0.14, 7, 5), 0xff8a1e, { at: [0, 1.76, -0.1] });
  },
  // a fuel bowser: a cab, a tank, the hose reel at the back
  2: () => {
    const k = chassis(
      new Kit(CAR_INK)
        .add(cbox(1.76, 1.2, 1.1, 0.14), 0xffffff, { at: [0, 1.15, 1.5], ...PAINT })
        .add(cbox(1.6, 0.5, 0.1, 0.04), GLASS, { at: [0, 1.4, 2.06], ink: false })
        .add(cbox(1.7, 0.2, 3.1, 0.04), DARK, { at: [0, 0.68, -0.6] })
        .add(cyl(0.86, 0.86, 2.9, 12).rotateX(Math.PI / 2), 0xe6e8ea, { at: [0, 1.5, -0.62] })
        .add(cyl(0.88, 0.88, 0.5, 12).rotateX(Math.PI / 2), 0xffffff, { at: [0, 1.5, -0.62], ink: false, ...PAINT })
        .add(cyl(0.3, 0.3, 0.3, 9), STEEL, { at: [0, 2.4, -0.6] }),
      4.3,
    );
    return k
      .add(new THREE.TorusGeometry(0.42, 0.11, 6, 14), RED, { at: [0, 1.5, -2.12], ink: false })
      .add(cyl(0.16, 0.16, 0.1, 8).rotateX(Math.PI / 2), DARK, { at: [0, 1.5, -2.12], ink: false });
  },
};

/** The taxiways: from the grass, metres out, to their middle line, to the grass again. */
const TAXI: [number, number, number] = [19, 25.5, 32];

/** A light aircraft on its wheels, nose +z, its stripe the instance's colour. */
const plane = () =>
  cached('lightplane', () => {
    const k = new Kit(0.06)
      .add(box(1.15, 1.25, 3), WHITE, { at: [0, 1.6, 0.5] })
      .add(cyl(0.72, 0.24, 3.4, 6).rotateX(Math.PI / 2), WHITE, { at: [0, 1.7, -2.5] })
      .add(box(1.18, 0.3, 3.02), 0xffffff, { at: [0, 1.4, 0.5], ink: false, ...PAINT })
      .add(box(1.0, 0.6, 1.1), GLASS, { at: [0, 2.1, 1.0] })
      .add(box(9.4, 0.16, 1.4), 0xffffff, { at: [0, 2.5, 0.5], ...PAINT })
      .add(box(3.2, 0.12, 0.8), WHITE, { at: [0, 1.8, -3.9] })
      .add(box(0.14, 1.5, 0.95), 0xffffff, { at: [0, 2.5, -4], rot: [-0.25, 0, 0], ...PAINT })
      .add(box(0.16, 2, 0.08), DARK, { at: [0, 1.5, 2.14], rot: [0, 0, 0.5] });
    for (const x of [-0.9, 0, 0.9])
      k.add(cyl(0.3, 0.3, 0.2, 8).rotateZ(Math.PI / 2), DARK, { at: [x, 0.3, x ? 0.4 : 1.7] }).add(
        box(0.1, 0.8, 0.1),
        STEEL,
        { at: [x * 0.8, 0.75, x ? 0.4 : 1.7], ink: false },
      );
    return k.build();
  });

/** A flight of steps on wheels, going up to nothing, a dummy waiting at the top of it. */
const steps = () =>
  cached('airsteps', () => {
    const k = wheels(new Kit(0.05), 0.9, [-1.6, 1.5], 0.3).add(box(1.7, 0.3, 4), YELLOW, { at: [0, 0.6, 0] });
    for (let i = 0; i < 6; i++) k.add(box(1.5, 0.12, 0.6), STEEL, { at: [0, 0.9 + i * 0.42, 1.7 - i * 0.56] });
    for (const s of [-1, 1])
      k.add(box(0.08, 0.1, 4.2), RED, { at: [s * 0.8, 3, 0], rot: [0.64, 0, 0], ink: false }).add(
        box(0.1, 2.8, 0.1),
        STEEL,
        {
          at: [s * 0.8, 1.9, -1.5],
          ink: false,
        },
      );
    return dummy(k, [0, 3.06, -1.2], 'wave', BLUE).build();
  });

/** Luggage nobody came for, in a heap round a cone. */
const heap = () =>
  cached('lostbags', () => {
    const k = new Kit(0.045);
    CASES.forEach((c, i) =>
      bag(k, [Math.sin(i * 2.2) * 0.75, 0.32 + (i % 3) * 0.36, Math.cos(i * 2.2) * 0.6], c, 0.8, 0.5, 1.1, i * 1.3),
    );
    return k.add(prism(0.7, 0.9, 0.7), 0xf07a28, { at: [1.6, 0, 0.6] }).build();
  });

/** A lamp at the grass's edge: blue, the one thing on an airfield that looks nice at night. */
const edgeLamp = () =>
  cached('edgelamp', () =>
    new Kit(0.025)
      .add(cyl(0.05, 0.12, 0.34, 6), YELLOW, { at: [0, 0.15, 0] })
      .add(ball(0.15, 7, 5), 0x3f8cff, { at: [0, 0.42, 0] })
      .build(),
  );

function dress(C: Chunks, { env, seed, length, free, stand }: Dress): void {
  const rnd = new Prng(seed * 59 + 7);
  const far = length + 260;
  // the taxiways: concrete in slabs, the yellow line down the middle
  const slab = new THREE.Color(env.ground[0]).lerp(new THREE.Color(0xc4c6c4), 0.82);
  const line = new THREE.Color(slab).lerp(new THREE.Color(YELLOW), 0.85);
  const mat = C.keep(toonMaterial({ vertexColors: true }));
  const joints = new THREE.Color(slab).multiplyScalar(0.86);
  // it follows the drawn ground, whose columns bend at 20 m and beyond: one of its own on each
  lay(C, length, mat, [
    [[TAXI[0], 20, 22, 28, TAXI[2]], 0.07, (z) => (Math.round(z / 2) % 5 ? slab : joints)],
    [[TAXI[1] - 0.14, TAXI[1] + 0.14], 0.11, () => line],
  ]);

  const planes: Placed[] = [];
  const stairs: Placed[] = [];
  const bags: Placed[] = [];
  const lamps: Placed[] = [];
  for (const side of [-1, 1]) {
    for (let z = 34 + rnd.float() * 30; z < far; z += 26 + rnd.float() * 44) {
      const x = side * (TAXI[1] + (rnd.float() - 0.5) * 5);
      const what = rnd.float();
      const yaw = rnd.float() * Math.PI * 2;
      const c = new THREE.Color(CASES[rnd.int(CASES.length)]);
      if (!free(x, z, 5.6)) continue;
      if (what < 0.6) planes.push({ z, m: stand(x, z, 0.05, yaw), c });
      else if (what < 0.78) stairs.push({ z, m: stand(x, z, 0.05, yaw) });
      else bags.push({ z, m: stand(x, z, 0.05, yaw) });
    }
    for (let z = -20; z < far; z += 9) if (free(side * 13.6, z, 0.4)) lamps.push({ z, m: stand(side * 13.6, z, 0, 0) });
  }
  C.sliced(plane(), paintedMaterial(), planes);
  C.sliced(steps(), paintedMaterial(), stairs);
  C.sliced(heap(), paintedMaterial(), bags);
  C.sliced(edgeLamp(), paintedMaterial(), lamps);
}

export const airport: ZonePack = {
  key: 'airport',
  cars,
  rules: {
    jet: { every: 210, x: [54, 62], r: 19, upright: true, s: [1, 1.1], facing: 'road' },
    tower: { every: 420, x: [38, 44], r: 6, upright: true, s: [1, 1.15], facing: 'road' },
    hangar: { every: 240, x: [48, 56], r: 14, upright: true, s: [1, 1.1], facing: 'road' },
    sock: { every: 95, x: [16, 16.6], r: 1.4, upright: true, s: [0.9, 1.1], facing: 'front', small: true },
  },
  models: { jet, tower, hangar, sock },
  glow: { jet: jetGlow, tower: towerGlow, hangar: hangarGlow },
  rigs: { tower: radar, sock: sway },
  hazard: train,
  bare: (x) => Math.abs(x) > 14.6,
  dress,
};
