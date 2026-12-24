// The proving ground (G18b, licence class SS's road), where the dummies come from. A test hall with a target on
// its doors, a tower that lets cars drop, a wrecking ball that never stops, cars that found the concrete, flood
// lights; striped kerbs, tyre walls, cones in rows, dummies on racks waiting their turn. A prototype in its
// disguise, a car covered in test marks and a measuring van in the traffic, crash sleds shot across the road on
// rails. Built like every other roadside: code-made, vertex-coloured, outlined; no words, no brand.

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
const WHITE = 0xf2efe6;
const DARK = 0x2a2b32;
const STEEL = 0x9aa3ae;
const YELLOW = 0xf8c81c;
const CONCRETE = 0xb4b2aa;
const GLASS = 0x7fa8c8;
const ORANGE = 0xf07a28;
const LAMP = 0xfff6d8;

/** A crash-test mark, quarters of black and yellow, `r` across its radius, facing +z at `at`. */
const target = (k: Kit, r: number, at: [number, number, number], yaw = 0) => {
  const turn = (g: THREE.BufferGeometry) => g.rotateY(yaw);
  k.add(turn(new THREE.CircleGeometry(r, 16)), YELLOW, { at, ink: false });
  const [dx, dz] = [Math.sin(yaw) * 0.02, Math.cos(yaw) * 0.02];
  for (const a of [0, Math.PI])
    k.add(turn(new THREE.CircleGeometry(r * 0.92, 5, a, Math.PI / 2)), DARK, {
      at: [at[0] + dx, at[1], at[2] + dz],
      ink: false,
    });
  return k;
};
/** A bar `len` long along x in black and yellow lengths. */
const hazardBar = (k: Kit, len: number, h: number, d: number, at: [number, number, number], n = 8) => {
  k.add(box(len, h, d), YELLOW, { at });
  for (let i = 0; i < n; i += 2)
    k.add(box(len / n, h * 1.04, d * 1.04), DARK, {
      at: [at[0] - len / 2 + ((i + 0.5) * len) / n, at[1], at[2]],
      ink: false,
    });
  return k;
};

/** A crumpled car, nose to +z and flat: the bonnet folded up, the front wheels splayed. */
function crumpled(c: number): THREE.BufferGeometry {
  const k = new Kit(0.05)
    .add(cbox(1.75, 0.62, 2.3, 0.12), c, { at: [0, 0.72, -0.7] })
    .add(cbox(1.5, 0.58, 1.5, 0.14), GLASS, { at: [0, 1.28, -0.75] })
    .add(cbox(1.42, 0.1, 1.2, 0.04), c, { at: [0, 1.6, -0.8] })
    .add(cbox(1.65, 0.1, 0.9, 0.03), c, { at: [0, 1.28, 0.68], rot: [0.75, 0, 0.05] })
    .add(cbox(1.6, 0.1, 0.8, 0.03), c, { at: [0.04, 1.22, 1.2], rot: [-0.8, 0.06, -0.06] })
    .add(cbox(1.7, 0.5, 0.7, 0.1), DARK, { at: [0, 0.6, 0.9], rot: [0, 0.05, 0.04] });
  for (const s of [-1, 1])
    k.add(cyl(0.33, 0.33, 0.24, 10).rotateZ(Math.PI / 2), DARK, { at: [s * 0.8, 0.33, -1.2] }).add(
      cyl(0.33, 0.33, 0.24, 10).rotateZ(Math.PI / 2),
      DARK,
      { at: [s * 0.95, 0.33, 0.85], rot: [0, s * 0.5, s * 0.3] },
    );
  return k.build();
}

/** The test hall: long and low under a sawtooth roof, one great door in hazard stripes, a target over it. */
function hall(): THREE.BufferGeometry {
  const k = new Kit(0.15)
    .add(box(34, 9.5, 18), 0xdfe2e2, { at: [0, 4.6, 0] })
    .add(box(34.2, 1.3, 18.2), ORANGE, { at: [0, 8.2, 0], ink: false })
    .add(box(9.6, 7, 0.4), DARK, { at: [-7, 3.4, 8.9], ink: false });
  for (let i = 0; i < 4; i++)
    k.add(prism(8.5, 3, 18), i % 2 ? CONCRETE : 0xc8cbca, { at: [-12.75 + i * 8.5, 9.4, 0] }).add(
      box(6, 0.8, 0.2),
      GLASS,
      {
        at: [-12.75 + i * 8.5, 7, 9.05],
        ink: false,
      },
    );
  hazardBar(k, 11, 0.8, 0.5, [-7, 7.3, 9.1], 10);
  for (const s of [-1, 1]) k.add(box(0.8, 7, 0.5), YELLOW, { at: [-7 + s * 5.2, 3.4, 9.1] });
  // the door is half down, a car's tail and a dummy under it
  for (let i = 0; i < 3; i++)
    k.add(box(9.4, 1.1, 0.2), i % 2 ? STEEL : CONCRETE, { at: [-7, 6.3 - i * 1.1, 9.15], ink: false });
  target(k, 2.6, [8, 4.6, 9.12]);
  return dummy(k, [-3.6, 0, 9.8], 'wave', ORANGE)
    .add(crumpled(RED), -1, { at: [-8, 0, 10.4], rot: [0, Math.PI - 0.2, 0], ink: false })
    .build();
}
const hallGlow = () => {
  const k = new Kit(0).add(box(8.6, 0.2, 0.3), LAMP, { at: [-7, 3.5, 9.3] });
  for (let i = 0; i < 4; i++) if (i !== 1) k.add(box(5.8, 0.7, 0.1), 0xffe9a8, { at: [-12.75 + i * 8.5, 7, 9.2] });
  return k.build();
};

/** A concrete block, a car that has found it nose first, its dummy out through the windscreen and up the face. */
function wreck(): THREE.BufferGeometry {
  const k = new Kit(0.06)
    .add(box(4.6, 2.5, 1.5), CONCRETE, { at: [0, 1.2, -2.1] })
    .add(box(4.8, 0.3, 1.7), 0xc8c6bd, { at: [0, 2.5, -2.1] })
    .add(crumpled(0x3b7dd8), -1, { at: [0, 0, 0.1], rot: [0, Math.PI, 0], ink: false });
  hazardBar(k, 4.62, 0.4, 0.06, [0, 2.1, -1.33], 10);
  dummy(k, [0.3, 1.62, -0.5], 'splat', ORANGE);
  for (const [x, z] of [
    [2.3, 1.2],
    [-2.2, 0.6],
    [1.7, 2.4],
  ])
    k.add(box(0.5, 0.12, 0.34), DARK, { at: [x, 0.08, z], rot: [0, x, 0] });
  return k.build();
}

/** The drop tower's height. */
const TOP = 23;
/** The drop tower: four legs, ladders of bracing, a winch on top, a pad of tyres and a target below. */
function drop(): THREE.BufferGeometry {
  const k = new Kit(0.12)
    .add(box(9, 0.8, 9), CONCRETE, { at: [0, 0.3, 0] })
    .add(box(8.4, 1, 8.4), YELLOW, { at: [0, TOP, 0] })
    .add(box(3, 1.8, 2.4), RED, { at: [0, TOP + 1.3, 0] })
    .add(box(8.6, 0.35, 8.6), DARK, { at: [0, TOP - 0.1, 0], ink: false });
  for (const x of [-1, 1])
    for (const z of [-1, 1]) k.add(box(0.7, TOP, 0.7), WHITE, { at: [x * 3.7, TOP / 2, z * 3.7] });
  for (let y = 3; y < TOP - 2; y += 4.6)
    for (const s of [-1, 1]) {
      const tilt = Math.atan2(4.2, 7.4);
      k.add(box(8.5, 0.25, 0.25), y % 2 > 1 ? RED : WHITE, {
        at: [0, y + 2, s * 3.7],
        rot: [0, 0, s * tilt],
        ink: false,
      })
        .add(box(0.25, 0.25, 8.5), WHITE, { at: [s * 3.7, y + 2, 0], rot: [s * tilt, 0, 0], ink: false })
        .add(box(7.4, 0.3, 0.3), RED, { at: [0, y, s * 3.7], ink: false });
    }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    k.add(cyl(0.8, 0.8, 0.6, 9), DARK, { at: [Math.sin(a) * 2.2, 1, Math.cos(a) * 2.2] });
  }
  return k.build();
}
/** What it drops, nose down: hauled up, held, let go, a bounce or two. */
const falling: Rig = {
  n: 1,
  cy: TOP / 2,
  r: TOP / 2 + 2,
  geo: () =>
    cached('mover:dropcar', () =>
      new Kit(0)
        .add(crumpled(ORANGE).rotateX(Math.PI / 2), -1, { ink: false })
        .add(cyl(0.09, 0.09, 2.6, 5), DARK, { at: [0, 3.2, 0] })
        .add(ball(0.3, 6, 4), RED, { at: [0, 4.6, 0] })
        .build(),
    ),
  pose(t, _i, phase, out) {
    const u = ((t / 8 + phase) % 1) * 8;
    const low = 2.6;
    const high = TOP - 6;
    let y = low;
    if (u < 4.4) y = low + (high - low) * (u / 4.4);
    else if (u < 5.6) y = high;
    else {
      const f = u - 5.6;
      const down = Math.sqrt((2 * (high - low)) / 26);
      y = f < down ? high - 13 * f * f : low + Math.max(0, 1.7 * Math.sin(Math.min(1, (f - down) / 0.7) * Math.PI));
    }
    out.makeRotationY(phase * 6 + u * 0.12).setPosition(0, y, 0);
  },
};

/** A light mast by the road: a lattice pole, a rack of lamps turned on it, a loudhailer, a camera watching. */
function flood(): THREE.BufferGeometry {
  const k = new Kit(0.05)
    .add(box(1.3, 0.7, 1.3), YELLOW, { at: [0, 0.3, 0] })
    .add(box(1.34, 0.2, 1.34), DARK, { at: [0, 0.36, 0], ink: false })
    .add(cyl(0.12, 0.2, 8.4, 6), STEEL, { at: [0, 4.6, 0] })
    .add(box(2.9, 1.9, 0.24), DARK, { at: [0, 9, 0.1], rot: [0.3, 0, 0] })
    .add(cbox(0.4, 0.4, 0.8, 0.08), WHITE, { at: [0.5, 5.6, 0.35], rot: [0.35, 0.4, 0] })
    .add(cyl(0.14, 0.14, 0.14, 7).rotateX(Math.PI / 2), DARK, { at: [0.68, 5.45, 0.75], ink: false })
    .add(new THREE.ConeGeometry(0.4, 0.7, 8).rotateX(-Math.PI / 2), RED, { at: [-0.45, 6.4, 0.3] });
  for (let i = 0; i < 6; i++)
    k.add(cbox(0.76, 0.7, 0.12, 0.05), LAMP, {
      at: [-0.9 + (i % 3) * 0.9, 9.45 - Math.floor(i / 3) * 0.88, 0.12 + Math.floor(i / 3) * -0.27 + 0.27],
      rot: [0.3, 0, 0],
      ink: false,
    });
  return k.build();
}
const floodGlow = () => {
  const k = new Kit(0);
  for (let i = 0; i < 6; i++)
    k.add(box(0.76, 0.7, 0.12), 0xfffbe8, {
      at: [-0.9 + (i % 3) * 0.9, 9.45 - Math.floor(i / 3) * 0.88, 0.17 + Math.floor(i / 3) * -0.27 + 0.27],
      rot: [0.3, 0, 0],
    });
  return k.build();
};

/** Where the wrecking ball hangs from, and its rope. */
const HANG = 15.4;
const ROPE = 11;
/** The wrecking ball's gantry over a car that has had plenty of it. */
const swing = () => {
  const k = new Kit(0.11).add(box(1, 1, 7), YELLOW, { at: [0, HANG + 0.3, 0] });
  for (const z of [-1, 1])
    for (const s of [-1, 1])
      k.add(box(0.7, 16.6, 0.7), YELLOW, { at: [s * 3.2, 7.7, z * 3.2], rot: [0, 0, s * 0.4] }).add(
        box(0.74, 1.6, 0.74),
        DARK,
        {
          at: [s * 4.6, 4.4, z * 3.2],
          rot: [0, 0, s * 0.4],
          ink: false,
        },
      );
  // what it hit last
  return k
    .add(crumpled(0x8a5cc8), -1, { at: [6.6, 0, 0], rot: [0, -1.2, 0], scale: [1.4, 1.15, 1.4], ink: false })
    .build();
};
const pendulum: Rig = {
  n: 1,
  cy: HANG - 5,
  r: ROPE + 3,
  geo: () =>
    cached('mover:wrecker', () =>
      target(
        target(
          new Kit(0.1)
            .add(cyl(0.12, 0.12, ROPE, 5), DARK, { at: [0, -ROPE / 2, 0], ink: false })
            .add(ball(1.7, 12, 9), RED, { at: [0, -ROPE - 1, 0] }),
          0.95,
          [0, -ROPE - 1, 1.6],
        ),
        0.95,
        [0, -ROPE - 1, -1.6],
        Math.PI,
      ).build(),
    ),
  pose: (t, _i, phase, out) => void out.makeRotationZ(0.72 * Math.sin(t * 0.95 + phase * 20)).setPosition(0, HANG, 0),
};

/** How far each side of the road's middle the sled's rails go, m: to where it waits (HAZARD.sled.clear), and a bit. */
const RAIL = 11.4;
/** Where the lamps by the rails stand: this far out, on the riders' side (the model's -x is towards them). */
const LAMPS: [number, number][] = [
  [-1.5, 8.5],
  [-1.5, -8.5],
];
/** The sled that crosses the road (part 0, the same both ways round), its rails with a lamp each side (1), them lit (2). */
function sled(part = 0): THREE.BufferGeometry {
  if (part === 2)
    return cached('sledlit', () => {
      const k = new Kit(0);
      for (const [x, z] of LAMPS)
        k.add(cyl(0.27, 0.27, 0.06, 12).rotateZ(Math.PI / 2), 0xff3a24, { at: [x - 0.2, 1.95, z] });
      return k.build();
    });
  if (part === 1)
    return cached('sledrails', () => {
      const k = new Kit(0.03);
      // flush with the road: nobody trips over the rails themselves
      for (const s of [-1, 1]) k.add(box(0.16, 0.05, RAIL * 2), 0xc9cfd6, { at: [s * 0.5, 0.012, 0], ink: false });
      for (let z = -RAIL + 0.5; z < RAIL; z += 1.6)
        k.add(box(1.5, 0.03, 0.4), Math.round((z + RAIL) / 1.6) % 2 ? YELLOW : DARK, { at: [0, 0.008, z], ink: false });
      for (const [x, z] of LAMPS) {
        k.add(cyl(0.06, 0.09, 1.9, 6), WHITE, { at: [x + 0.08, 0.95, z] })
          .add(cbox(0.24, 0.7, 0.7, 0.08), DARK, { at: [x, 1.95, z] })
          .add(cyl(0.24, 0.24, 0.1, 12).rotateZ(Math.PI / 2), 0x5a1a16, { at: [x - 0.12, 1.95, z], ink: false })
          .add(box(0.1, 0.34, 1.1), YELLOW, { at: [x, 1.2, z] });
        for (const s of [-1, 0, 1]) k.add(box(0.11, 0.35, 0.18), DARK, { at: [x, 1.2, z + s * 0.38], ink: false });
      }
      return k.build();
    });
  return cached('sled', () => {
    const k = new Kit(0.035)
      .add(cbox(1.5, 0.26, 2.5, 0.06), YELLOW, { at: [0, 0.3, 0] })
      .add(cbox(0.6, 0.16, 0.7, 0.05), DARK, { at: [0, 0.5, 0] })
      .add(box(0.56, 0.8, 0.12), DARK, { at: [0, 0.95, 0.32], rot: [0.1, 0, 0] });
    for (const s of [-1, 1]) {
      k.add(box(0.14, 0.16, 2.3), DARK, { at: [s * 0.5, 0.12, 0], ink: false })
        .add(box(1.4, 0.95, 0.12), WHITE, { at: [0, 0.85, s * 1.18] })
        .add(box(0.14, 0.14, 0.7), DARK, { at: [s * 0.56, 0.6, s * 0.86], rot: [s * 0.8, 0, 0], ink: false });
      target(k, 0.42, [0, 0.86, s * 1.25], s > 0 ? 0 : Math.PI);
    }
    return dummy(k, [0, 0.62, 0], 'sit', ORANGE, 2.2).build();
  });
}

const cars = {
  // the prototype: dazzle paint all over, so nobody can tell what it is
  0: () => {
    const k = saloon(3.8, 2.0, -0.45, 0.58);
    const rnd = new Prng(41);
    for (const s of [-1, 1])
      for (let i = 0; i < 11; i++)
        k.add(box(0.02, 0.1 + rnd.float() * 0.14, 0.34 + rnd.float() * 0.3), i % 2 ? DARK : WHITE, {
          at: [s * 0.868, 0.62 + (i % 2) * 0.24 + rnd.float() * 0.06, -1.55 + i * 0.31],
          rot: [i % 3 ? 0.7 : -0.7, 0, 0],
          ink: false,
        });
    for (let i = 0; i < 9; i++)
      k.add(box(0.5, 0.02, 0.16), i % 2 ? DARK : WHITE, {
        at: [-0.45 + (i % 3) * 0.45, 1.69, -1.05 + Math.floor(i / 3) * 0.5],
        rot: [0, i % 2 ? 0.8 : -0.8, 0],
        ink: false,
      });
    return k.add(box(0.05, 0.9, 0.05), DARK, { at: [-0.6, 2, -1.1], ink: false });
  },
  // the crash car: marks on its doors and boot, a dummy looking out of the roof
  1: () => {
    const k = saloon(4.4, 2.0, -0.15).add(cbox(0.9, 0.06, 0.9, 0.02), DARK, { at: [0, 1.69, -0.1], ink: false });
    for (const s of [-1, 1]) {
      target(k, 0.27, [s * 0.885, 0.82, 0.2], (s * Math.PI) / 2);
      k.add(box(0.02, 0.1, 3.9), YELLOW, { at: [s * 0.867, 1.04, 0], ink: false });
    }
    target(k, 0.26, [0, 0.86, -2.24], Math.PI);
    return dummy(k, [0, 1.16, -0.1], 'sit', ORANGE, 2.5);
  },
  // the measuring van: a rack of lamps, a dish, a wheel on an arm behind
  2: () => {
    const k = chassis(
      new Kit(CAR_INK)
        .add(cbox(1.8, 1.6, 3.0, 0.14), WHITE, { at: [0, 1.36, -0.65] })
        .add(cbox(1.74, 1.0, 1.25, 0.18), 0xffffff, { at: [0, 0.95, 1.4], ...PAINT })
        .add(cbox(1.6, 0.6, 0.5, 0.1), GLASS, { at: [0, 1.5, 1.15], rot: [-0.4, 0, 0] })
        .add(cbox(1.84, 0.3, 3.02, 0.04), ORANGE, { at: [0, 1.0, -0.65], ink: false })
        .add(cyl(0.05, 0.05, 0.6, 5), DARK, { at: [0, 2.4, -1.2], ink: false })
        .add(new THREE.ConeGeometry(0.55, 0.3, 10).rotateX(1.1), STEEL, { at: [0, 2.8, -1.1] }),
      4.3,
    );
    for (const s of [-1, 1]) k.add(ball(0.14, 7, 5), ORANGE, { at: [s * 0.6, 2.24, 0.5] });
    target(k, 0.36, [0, 1.55, -2.17], Math.PI);
    return k;
  },
};

/** Five tyres in a heap, the top one painted. */
const tyres = () =>
  cached('tyrestack', () => {
    const k = new Kit(0.04);
    for (let i = 0; i < 4; i++)
      k.add(cyl(0.56, 0.56, 0.34, 10), i === 3 ? 0xffffff : i % 2 ? WHITE : DARK, {
        at: [Math.sin(i * 2.4) * 0.05, 0.16 + i * 0.35, Math.cos(i * 2.4) * 0.05],
        ...(i === 3 ? PAINT : null),
      });
    return k.add(cyl(0.3, 0.3, 0.04, 9), DARK, { at: [0, 1.39, 0], ink: false }).build();
  });

/** Four cones in a row along the course. */
const cones = () =>
  cached('conerow', () => {
    const k = new Kit(0.03);
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 2.2;
      k.add(box(0.5, 0.08, 0.5), DARK, { at: [0, 0.03, z], ink: false })
        .add(new THREE.ConeGeometry(0.24, 0.85, 8), ORANGE, { at: [0, 0.48, z] })
        .add(cyl(0.12, 0.165, 0.2, 8), WHITE, { at: [0, 0.5, z], ink: false });
    }
    return k.build();
  });

/** A rail with the next three dummies hung on it by the shoulders. */
const rack = () =>
  cached('dummyrack', () => {
    const k = new Kit(0.05).add(box(3.8, 0.12, 0.12), STEEL, { at: [0, 2.35, 0] });
    for (const s of [-1, 1])
      k.add(box(0.12, 2.4, 0.12), STEEL, { at: [s * 1.85, 1.2, 0] }).add(box(0.12, 0.12, 1.3), DARK, {
        at: [s * 1.85, 0.1, 0],
      });
    [ORANGE, 0x3b7dd8, 0x53a35c].forEach((c, i) => dummy(k, [(i - 1) * 1.15, 0.36, 0], i === 1 ? 'wave' : 'splat', c));
    return k.build();
  });

function dress(C: Chunks, { env, seed, length, free, stand }: Dress): void {
  const rnd = new Prng(seed * 59 + 7);
  const far = length + 260;
  const mat = C.keep(toonMaterial({ vertexColors: true }));
  const flat = new THREE.Color(env.ground[0]);
  const pale = flat.clone().lerp(new THREE.Color(WHITE), 0.75);
  const hot = flat.clone().lerp(new THREE.Color(YELLOW), 0.88);
  const ink = new THREE.Color(DARK);
  // the kerb in black and yellow, then a lane of the test track: its two edges and a dashed middle
  lay(C, length, mat, [
    [[13.9, 14.5], 0.1, (z) => (Math.round(z / 2) % 4 < 2 ? hot : ink)],
    [[18.4, 18.65], 0.07, () => pale],
    [[23.6, 23.9], 0.07, () => pale],
    [[21.1, 21.3], 0.07, (z) => (Math.round(z / 2) % 6 < 3 ? pale : flat)],
  ]);

  const stacks: Placed[] = [];
  const rows: Placed[] = [];
  const racks: Placed[] = [];
  const caps = [RED, YELLOW, WHITE, 0x3b7dd8].map((c) => new THREE.Color(c));
  for (const side of [-1, 1])
    for (let z = 14 + rnd.float() * 20; z < far; z += 14 + rnd.float() * 26) {
      const what = rnd.float();
      if (what < 0.45) {
        // a wall of tyres, three to six of them
        const n = 3 + rnd.int(4);
        const x = side * (15.6 + rnd.float() * 0.8);
        for (let i = 0; i < n; i++)
          if (free(x, z + i * 1.2, 0.8))
            stacks.push({ z: z + i * 1.2, m: stand(x, z + i * 1.2, 0, rnd.float() * 6), c: caps[i % caps.length] });
      } else if (what < 0.8) {
        const x = side * (19.6 + rnd.float() * 3);
        if (free(x, z, 3.6)) rows.push({ z, m: stand(x, z, 0.05, (rnd.float() - 0.5) * 0.3) });
      } else {
        const x = side * (16.4 + rnd.float() * 1.2);
        if (free(x, z, 2)) racks.push({ z, m: stand(x, z, 0, (side * Math.PI) / 2 + side * 0.7) });
      }
    }
  C.sliced(tyres(), paintedMaterial(), stacks);
  C.sliced(cones(), paintedMaterial(), rows);
  C.sliced(rack(), paintedMaterial(), racks);
}

export const track: ZonePack = {
  key: 'track',
  cars,
  rules: {
    hall: { every: 270, x: [50, 58], r: 18, upright: true, s: [1, 1.1], facing: 'road' },
    drop: { every: 300, x: [39, 44], r: 7, upright: true, s: [1, 1.1], facing: 'any' },
    swing: { every: 280, x: [43, 49], r: 11, upright: true, s: [1, 1.1], facing: 'road' },
    wreck: { every: 85, x: [27.5, 30], r: 3.4, upright: true, s: [1, 1.15], facing: 'any', small: true },
    flood: { every: 60, x: [16, 16.6], r: 1.1, upright: true, s: [0.95, 1.05], facing: 'road', small: true },
  },
  models: { hall, drop, swing, wreck, flood },
  glow: { hall: hallGlow, flood: floodGlow },
  rigs: { drop: falling, swing: pendulum },
  hazard: sled,
  bare: (x) => Math.abs(x) > 13.4,
  dress,
};
