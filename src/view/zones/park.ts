// The funfair (G18b, licence class S's road). Big wheels turning with their cabins on, a coaster whose train comes
// out of one hut and goes into the other, carousels, striped big tops; prize stalls along the road with strings of
// bulbs behind them, benches, balloons. A dodgem that got out, an ice-cream van and somebody's giant teddy in the
// traffic, teacups spinning across the road. Built like every other roadside: code-made, vertex-coloured,
// outlined; no words, no brand.

import * as THREE from 'three';
import { Prng } from '../../sim/rng';
import type { Chunks, Placed } from '../chunks';
import type { Rig } from '../moverModels';
import { ball, box, cyl, dummy } from '../markShapes';
import { CAR_INK, PAINT, cbox, chassis, saloon } from '../props';
import { Kit, cached, paintedMaterial } from '../toon';
import type { Dress, ZonePack } from './pack';

const RED = 0xe2483a;
const WHITE = 0xfaf3e4;
const DARK = 0x33303c;
const STEEL = 0xa4acb8;
const YELLOW = 0xffcb30;
const PINK = 0xf58ab0;
const TEAL = 0x33b3ac;
const BLUE = 0x4078d0;
const GLASS = 0x8fc0dc;
const MIX = [RED, YELLOW, TEAL, PINK, BLUE, 0x8a5cc8];
const BULB = 0xfff0b0;

/** A cone (or a drum) in `n` stripes of two colours, its side only, `r0` at the top, middle at `at`. */
function striped(
  k: Kit,
  r0: number,
  r1: number,
  h: number,
  n: number,
  at: [number, number, number],
  a: number,
  b: number,
) {
  for (let i = 0; i < n; i++)
    k.add(new THREE.CylinderGeometry(r0, r1, h, 2, 1, true, (i / n) * Math.PI * 2, (Math.PI * 2) / n), i % 2 ? a : b, {
      at,
      ink: false,
    });
  // one outline round the lot, not one round every stripe
  return k.add(cyl(Math.max(0.01, r0 * 0.985), r1 * 0.985, h * 0.99, n), a, { at });
}

/** The big wheel's hub height and radius. */
const HUB = 15.6;
const RIM = 12.4;
/** The big wheel's legs, its platform and its ticket hut; the wheel itself turns (spinning). */
function wheel(): THREE.BufferGeometry {
  const k = new Kit(0.13).add(box(13, 0.9, 8), TEAL, { at: [0, 0.35, 0] }).add(box(13.2, 0.25, 8.2), YELLOW, {
    at: [0, 0.85, 0],
    ink: false,
  });
  for (const z of [-2.2, 2.2])
    for (const s of [-1, 1])
      k.add(box(0.7, 16.4, 0.6), WHITE, { at: [s * 3.1, HUB / 2, z], rot: [0, 0, s * 0.38] }).add(
        box(0.74, 1.5, 0.64),
        RED,
        { at: [s * 4.6, 4.1, z], rot: [0, 0, s * 0.38], ink: false },
      );
  return striped(k, 0.2, 2.2, 1.4, 8, [7.6, 3.6, 3], RED, WHITE)
    .add(box(2.4, 2.9, 2.4), YELLOW, { at: [7.6, 1.45, 3] })
    .add(box(1.4, 1, 0.2), DARK, { at: [7.6, 1.9, 4.2], ink: false })
    .add(cyl(0.9, 0.9, 5.6, 10).rotateX(Math.PI / 2), DARK, { at: [0, HUB, 0] })
    .build();
}
const spinning: Rig = {
  n: 1,
  cy: HUB,
  r: RIM + 2,
  geo: () =>
    cached('mover:bigwheel', () => {
      const k = new Kit(0.1);
      for (const z of [-1.3, 1.3])
        for (const [r, w] of [
          [RIM, 0.24],
          [RIM * 0.55, 0.16],
        ])
          k.add(new THREE.TorusGeometry(r, w, 4, 24), z > 0 ? WHITE : PINK, { at: [0, 0, z], ink: r === RIM });
      for (let i = 0; i < 6; i++)
        for (const z of [-1.3, 1.3])
          k.add(box(0.22, RIM * 2, 0.22), WHITE, { at: [0, 0, z], rot: [0, 0, (i * Math.PI) / 6], ink: false });
      // round cabins, so it doesn't matter which way up they are
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        k.add(ball(1.25, 9, 6), MIX[i % 6], { at: [Math.sin(a) * RIM, Math.cos(a) * RIM, 0] }).add(
          cyl(1.29, 1.29, 0.5, 9).rotateX(Math.PI / 2),
          DARK,
          { at: [Math.sin(a) * RIM, Math.cos(a) * RIM, 0], ink: false },
        );
      }
      return k
        .add(cyl(1.5, 1.5, 3.1, 10).rotateX(Math.PI / 2), YELLOW)
        .decal(1.25, RED, { at: [0, 0, 1.58] })
        .build();
    }),
  pose: (t, _i, phase, out) => void out.makeRotationZ((t / 24 + phase) * Math.PI * 2).setPosition(0, HUB, 0),
};
const wheelGlow = () => {
  const k = new Kit(0);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    for (const z of [-1.62, 1.62])
      k.add(ball(0.24, 5, 3), MIX[i % 4], { at: [Math.sin(a) * RIM, HUB + Math.cos(a) * RIM, z] });
  }
  return k.build();
};

/** Half the coaster's length, and its track's height `u` of the way along it (-1..1). */
const RUN = 23;
const climb = (u: number) => 2.4 + (1 - u * u) * (4.6 + 6.2 * Math.cos(u * 6.4) ** 2);
/** The coaster side on (its length along x): white lattice, red rails, a hut at each end. */
function coaster(): THREE.BufferGeometry {
  const k = new Kit(0.12);
  const N = 22;
  for (let i = 0; i < N; i++) {
    const [u, v] = [(i / N) * 2 - 1, ((i + 1) / N) * 2 - 1];
    const [y0, y1] = [climb(u), climb(v)];
    const len = Math.hypot((v - u) * RUN, y1 - y0) + 0.12;
    const rot: [number, number, number] = [0, 0, Math.atan2(y1 - y0, (v - u) * RUN)];
    const at = (z: number): [number, number, number] => [((u + v) / 2) * RUN, (y0 + y1) / 2, z];
    for (const z of [-1, 1]) k.add(box(len, 0.26, 0.26), RED, { at: at(z), rot });
    k.add(box(0.3, 0.16, 2.6), YELLOW, { at: at(0), rot, ink: false });
    if (i % 2) continue;
    for (const z of [-1.3, 1.3]) k.add(box(0.26, y0, 0.26), WHITE, { at: [u * RUN, y0 / 2, z], ink: i % 4 === 0 });
    const y = Math.min(y0, climb(((i + 2) / N) * 2 - 1));
    for (let h = 2.4; h < y; h += 2.6)
      k.add(box(3.6, 0.14, 0.12), WHITE, { at: [(u + 2 / N) * RUN, h, 1.3], ink: false }).add(
        box(4.4, 0.12, 0.12),
        WHITE,
        { at: [(u + 2 / N) * RUN, h - 1.2, -1.3], rot: [0, 0, 0.6], ink: false },
      );
  }
  for (const s of [-1, 1])
    striped(k, 0.3, 3.9, 2.4, 8, [s * (RUN + 1), 6.4, 0], PINK, WHITE)
      .add(box(4.6, 5.2, 4.6), TEAL, { at: [s * (RUN + 1), 2.6, 0] })
      .add(box(0.1, 2.9, 2.9), DARK, { at: [s * (RUN - 1.33), 3, 0], ink: false });
  return k.build();
}
/** Three cars, a dummy in each with its arms up: out of one hut, over the humps, into the other, then a wait inside. */
const cart: Rig = {
  n: 3,
  cy: 7,
  r: RUN + 4,
  geo: () =>
    cached('mover:coaster', () =>
      dummy(
        new Kit(0.07)
          .add(cbox(2.5, 0.9, 1.7, 0.25), BLUE, { at: [0, 0.75, 0] })
          .add(box(2.52, 0.24, 1.74), YELLOW, { at: [0, 0.7, 0], ink: false })
          .add(
            new Kit(0)
              .decal(0.5, WHITE)
              .build()
              .rotateY(Math.PI / 2),
            -1,
            { at: [1.27, 0.8, 0], ink: false },
          ),
        [0, 0.8, 0],
        'sit',
        RED,
        2.7,
      ).build(),
    ),
  pose(t, i, phase, out) {
    // quick down, slow over the top
    const s = ((t / 9 + phase) % 1) * 1.35 - i * 0.048;
    const u = Math.max(-1.05, Math.min(1.05, (s - 0.05) * 2.2 - 1.05));
    const slope = Math.atan2(climb(u + 0.01) - climb(u - 0.01), 0.02 * RUN);
    out.makeRotationZ(slope).setPosition(u * RUN, climb(u) + 0.1, 0);
  },
};

/** The carousel's floor, its middle and its steps; the roof and the horses go round (merry). */
const carousel = () =>
  new Kit(0.1)
    .add(cyl(6, 6.3, 0.7, 16), TEAL, { at: [0, 0.3, 0] })
    .add(cyl(6.05, 6.05, 0.2, 16), YELLOW, { at: [0, 0.6, 0], ink: false })
    .add(cyl(1.5, 1.5, 5, 10), WHITE, { at: [0, 3, 0] })
    .add(cyl(1.54, 1.54, 1, 10), RED, { at: [0, 2.4, 0], ink: false })
    .build();
const merry: Rig = {
  n: 1,
  cy: 4,
  r: 7,
  geo: () =>
    cached('mover:carousel', () => {
      const k = striped(new Kit(0.09), 0.2, 6.6, 2.6, 16, [0, 7, 0], RED, WHITE)
        .add(cyl(6.6, 6.6, 0.7, 16), YELLOW, { at: [0, 5.4, 0] })
        .add(ball(0.5, 7, 5), YELLOW, { at: [0, 8.6, 0] });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const h = new Kit(0.07)
          .add(cyl(0.07, 0.07, 4.6, 5), YELLOW, { at: [0, 1.1, 0], ink: false })
          .add(cbox(0.6, 0.7, 1.7, 0.2), [WHITE, PINK, GLASS][i % 3], { at: [0, 0, 0] })
          .add(cbox(0.36, 1, 0.45, 0.12), [WHITE, PINK, GLASS][i % 3], { at: [0, 0.65, 0.85], rot: [0.5, 0, 0] })
          .add(cbox(0.34, 0.36, 0.75, 0.1), [WHITE, PINK, GLASS][i % 3], { at: [0, 1.1, 1.2] })
          .add(box(0.14, 0.9, 0.4), DARK, { at: [0, 0.8, 0.6], rot: [0.5, 0, 0], ink: false })
          .add(box(0.66, 0.2, 0.6), RED, { at: [0, 0.4, 0], ink: false });
        for (const x of [-0.18, 0.18])
          h.add(box(0.14, 0.8, 0.16), WHITE, { at: [x, -0.6, 0.6], rot: [-0.7, 0, 0], ink: false }).add(
            box(0.14, 0.8, 0.16),
            WHITE,
            { at: [x, -0.6, -0.6], rot: [0.6, 0, 0], ink: false },
          );
        k.add(h.build().rotateY(Math.PI / 2), -1, {
          at: [Math.sin(a) * 4.5, 2.1 + (i % 2) * 0.7, Math.cos(a) * 4.5],
          rot: [0, a, 0],
          ink: false,
        });
      }
      return k.build();
    }),
  pose: (t, _i, phase, out) =>
    void out.makeRotationY((t / 11 + phase) * Math.PI * 2).setPosition(0, 0.06 * Math.sin(t * 2), 0),
};
const ring = (n: number, r: number, y: number) => {
  const k = new Kit(0);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    k.add(ball(0.2, 5, 3), BULB, { at: [Math.sin(a) * r, y, Math.cos(a) * r] });
  }
  return k.build();
};

/** The big top: striped walls, a striped roof up to a king pole with a pennant, the way in to the road (+z). */
function tent(): THREE.BufferGeometry {
  const k = striped(new Kit(0.14), 11, 11.4, 5, 20, [0, 2.4, 0], BLUE, WHITE);
  striped(k, 3.4, 12.2, 4.6, 20, [0, 7.1, 0], RED, WHITE);
  striped(k, 0.2, 3.4, 4, 10, [0, 11.4, 0], RED, WHITE);
  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.5) / 20) * Math.PI * 2;
    k.add(new THREE.ConeGeometry(1, 1.4, 3).rotateX(Math.PI), i % 2 ? YELLOW : RED, {
      at: [Math.sin(a) * 12.05, 4.2, Math.cos(a) * 12.05],
      rot: [0, a, 0],
      scale: [1.7, 1, 0.2],
      ink: false,
    });
  }
  return k
    .add(box(4.4, 4.2, 0.5), DARK, { at: [0, 2, 11.1], ink: false })
    .add(box(1.3, 4.6, 0.4), YELLOW, { at: [-2.6, 2.2, 11.4], rot: [0, 0, 0.14] })
    .add(box(1.3, 4.6, 0.4), YELLOW, { at: [2.6, 2.2, 11.4], rot: [0, 0, -0.14] })
    .add(cyl(0.12, 0.12, 4, 5), DARK, { at: [0, 15, 0], ink: false })
    .add(new THREE.ConeGeometry(0.8, 3, 3).rotateZ(-Math.PI / 2), YELLOW, { at: [1.5, 16.2, 0], scale: [1, 1, 0.15] })
    .build();
}

/** A prize stall, its counter to the road (+z): a striped awning, shelves of balls and bears, bulbs round it. */
function stall(): THREE.BufferGeometry {
  const k = new Kit(0.05)
    .add(box(3.7, 0.95, 0.5), RED, { at: [0, 0.45, 1] })
    .add(box(3.9, 0.12, 0.7), WHITE, { at: [0, 0.95, 1] })
    .add(box(3.7, 2.7, 0.14), 0x59407e, { at: [0, 1.35, -1] })
    .add(box(3.4, 0.08, 0.4), WHITE, { at: [0, 1.3, -0.72], ink: false })
    .add(box(3.4, 0.08, 0.4), WHITE, { at: [0, 2, -0.72], ink: false });
  for (const s of [-1, 1])
    k.add(box(0.12, 2.7, 0.12), YELLOW, { at: [s * 1.8, 1.35, 1] }).add(box(0.1, 2.7, 2), 0x59407e, {
      at: [s * 1.85, 1.35, 0],
    });
  for (let i = 0; i < 8; i++)
    k.add(box(0.51, 0.08, 2.9), i % 2 ? WHITE : TEAL, {
      at: [-1.785 + i * 0.51, 2.86, 0.25],
      rot: [0.2, 0, 0],
      ink: false,
    }).add(box(0.51, 0.36, 0.06), i % 2 ? WHITE : TEAL, { at: [-1.785 + i * 0.51, 2.42, 1.67], ink: false });
  k.add(box(4.1, 0.05, 2.9), TEAL, { at: [0, 2.83, 0.25], rot: [0.2, 0, 0] });
  // the prizes: bears (three balls and two ears) and beach balls; one bear nobody has won yet
  const bear = (x: number, y: number, z: number, s: number, c: number) => {
    k.add(ball(0.2 * s, 6, 4), c, { at: [x, y + 0.18 * s, z] }).add(ball(0.15 * s, 6, 4), c, {
      at: [x, y + 0.45 * s, z],
    });
    for (const e of [-1, 1])
      k.add(ball(0.06 * s, 4, 3), c, { at: [x + e * 0.12 * s, y + 0.58 * s, z], ink: false }).add(
        ball(0.025 * s, 4, 2),
        DARK,
        { at: [x + e * 0.06 * s, y + 0.48 * s, z + 0.14 * s], ink: false },
      );
  };
  for (let i = 0; i < 4; i++) {
    bear(-1.35 + i * 0.9, 1.34, -0.66, 1, MIX[(i + 3) % 6]);
    k.add(ball(0.19, 6, 4), MIX[i], { at: [-1.35 + i * 0.9, 2.22, -0.66] });
  }
  bear(-1.2, 1, 0.98, 1.9, PINK);
  return dummy(k, [0.55, 0, 0.1], 'wave', YELLOW, 2.2).build();
}
const stallGlow = () => {
  const k = new Kit(0);
  for (let i = 0; i < 9; i++) k.add(ball(0.085, 5, 3), BULB, { at: [-1.9 + i * 0.475, 2.66, 1.74] });
  return k.add(box(3.4, 0.06, 0.06), BULB, { at: [0, 2.56, -0.8] }).build();
};

/** A teacup off its ride: a cup on its saucer, a handle, two dummies in it holding on. Spun by hazards.ts. */
const teacup = () =>
  cached('teacup', () => {
    const k = new Kit(0.035)
      .add(cyl(1.15, 0.7, 0.16, 16), WHITE, { at: [0, 0.14, 0] })
      .add(cyl(1.0, 0.55, 0.85, 14), PINK, { at: [0, 0.64, 0] })
      .add(cyl(1.02, 0.96, 0.14, 14), WHITE, { at: [0, 0.93, 0], ink: false })
      .add(cyl(0.9, 0.9, 0.02, 14), DARK, { at: [0, 1.04, 0], ink: false })
      .add(new THREE.TorusGeometry(0.28, 0.08, 5, 10), PINK, { at: [1.02, 0.64, 0] })
      .add(cyl(0.34, 0.34, 0.08, 10), YELLOW, { at: [0, 1.2, 0] });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      k.add(ball(0.13, 6, 4), WHITE, { at: [Math.sin(a) * 0.8, 0.62, Math.cos(a) * 0.8], ink: false });
    }
    dummy(k, [0, 0.62, -0.5], 'sit', TEAL, 2.4);
    const other = dummy(new Kit(0.035), [0, 0.62, -0.5], 'sit', RED, 1.9).build().rotateY(Math.PI);
    return k.add(other, -1, { ink: false }).build();
  });

const cars = {
  // a dodgem that found the gate open: a rubber skirt all round, the pole at the back with its spark plate
  0: () => {
    const k = new Kit(CAR_INK)
      .add(cbox(1.86, 0.5, 3.7, 0.22), DARK, { at: [0, 0.42, 0] })
      .add(cbox(1.6, 0.62, 3.3, 0.28), 0xffffff, { at: [0, 0.85, 0], ...PAINT })
      .add(cbox(1.2, 0.3, 1.3, 0.1), DARK, { at: [0, 1.1, -0.35], ink: false })
      .add(cbox(1.16, 0.75, 0.3, 0.12), WHITE, { at: [0, 1.35, -1.1] })
      .add(cyl(0.06, 0.06, 2.4, 6), STEEL, { at: [0, 2.3, -1.5], ink: false })
      .add(box(0.7, 0.06, 0.4), YELLOW, { at: [0, 3.5, -1.5] })
      .add(new THREE.TorusGeometry(0.24, 0.05, 5, 10), DARK, { at: [0, 1.42, 0.35], rot: [-0.6, 0, 0], ink: false });
    for (const s of [-1, 1])
      k.add(ball(0.17, 7, 5), 0xfff2c0, { at: [s * 0.5, 0.95, 1.6] }).add(box(0.36, 0.16, 0.05), 0xff4a36, {
        at: [s * 0.5, 0.92, -1.66],
        ink: false,
      });
    return dummy(k, [0, 0.98, -0.62], 'sit', MIX[2], 1.1);
  },
  // the giant teddy, won and strapped to the roof
  1: () => {
    const fur = 0xc98a4a;
    const k = saloon(4.4, 2.0, -0.15)
      .add(ball(0.6, 9, 6), fur, { at: [0, 2.12, -0.3], scale: [1, 0.95, 1.25] })
      .add(ball(0.46, 9, 6), fur, { at: [0, 2.6, -0.95] })
      .add(ball(0.2, 7, 5), 0xf0d0a0, { at: [0, 2.52, -1.35], ink: false })
      .add(ball(0.07, 5, 4), DARK, { at: [0, 2.6, -1.54], ink: false })
      .add(box(1.7, 0.05, 0.12), RED, { at: [0, 2.3, 0.1], ink: false });
    for (const s of [-1, 1])
      k.add(ball(0.17, 6, 4), fur, { at: [s * 0.36, 2.98, -0.9] })
        .add(ball(0.06, 5, 3), DARK, { at: [s * 0.17, 2.72, -1.34], ink: false })
        .add(ball(0.24, 7, 5), fur, { at: [s * 0.66, 2.1, -0.9], scale: [1, 0.8, 1.3] })
        .add(ball(0.25, 7, 5), fur, { at: [s * 0.5, 1.9, 0.55], scale: [1, 0.8, 1.4] });
    return k;
  },
  // an ice-cream van, the cone on its roof
  2: () => {
    const k = chassis(
      new Kit(CAR_INK)
        .add(cbox(1.8, 1.65, 3.1, 0.14), WHITE, { at: [0, 1.4, -0.6] })
        .add(cbox(1.74, 1.0, 1.2, 0.18), 0xffffff, { at: [0, 0.95, 1.4], ...PAINT })
        .add(cbox(1.6, 0.6, 0.5, 0.1), GLASS, { at: [0, 1.5, 1.15], rot: [-0.4, 0, 0] })
        .add(cbox(1.84, 0.36, 3.12, 0.04), 0xffffff, { at: [0, 0.86, -0.6], ink: false, ...PAINT })
        .add(cbox(1.2, 0.8, 0.04, 0.02), GLASS, { at: [0, 1.65, -2.16], ink: false })
        .add(new THREE.ConeGeometry(0.42, 1.0, 9).rotateX(Math.PI), 0xd89a4e, { at: [0, 2.62, -0.8] })
        .add(ball(0.46, 9, 6), PINK, { at: [0, 3.2, -0.8] })
        .add(ball(0.32, 8, 5), WHITE, { at: [0, 3.6, -0.8] })
        .add(ball(0.1, 6, 4), RED, { at: [0, 3.95, -0.8], ink: false }),
      4.3,
    );
    for (let i = 0; i < 6; i++)
      k.add(box(0.3, 0.3, 0.05), i % 2 ? RED : WHITE, {
        at: [-0.75 + i * 0.3, 2.2, -2.2],
        rot: [0.3, 0, 0],
        ink: false,
      });
    return k;
  },
};

const SPAN = 9;
/** One length of the bulb string along z: its post, the wire sagging to the next, the bulbs on it and the pennants. */
const bulbs = () =>
  cached('bulbs', () => {
    const k = new Kit(0.05)
      .add(box(0.16, 4.4, 0.16), WHITE, { at: [0, 2.1, -SPAN / 2] })
      .add(ball(0.24, 6, 4), RED, { at: [0, 4.4, -SPAN / 2] });
    const sag = (u: number) => 4.25 - 0.85 * (1 - (2 * u - 1) ** 2);
    for (let i = 0; i < 6; i++) {
      const [a, b] = [sag(i / 6), sag((i + 1) / 6)];
      const z = ((i + 0.5) / 6 - 0.5) * SPAN;
      k.add(box(0.05, 0.05, SPAN / 6 + 0.05), DARK, {
        at: [0, (a + b) / 2, z],
        rot: [-Math.atan2(b - a, SPAN / 6), 0, 0],
        ink: false,
      });
      k.add(new THREE.ConeGeometry(0.3, 0.6, 3).rotateX(Math.PI).scale(0.12, 1, 1), MIX[i], {
        at: [0, (a + b) / 2 - 0.32, z],
        ink: false,
      });
    }
    return k.build();
  });

/** A bunch of balloons tied to a weight, the biggest the instance's colour. */
const bunch = () =>
  cached('balloons', () => {
    const k = new Kit(0.04).add(box(0.4, 0.3, 0.4), DARK, { at: [0, 0.12, 0] });
    for (const [x, y, z, c] of [
      [0, 3.4, 0, -1],
      [-0.5, 2.9, 0.2, YELLOW],
      [0.5, 2.8, -0.2, TEAL],
      [0.1, 2.5, 0.5, PINK],
    ])
      k.add(ball(0.42, 8, 6), c < 0 ? 0xffffff : c, {
        at: [x, y, z],
        scale: [1, 1.18, 1],
        ...(c < 0 ? PAINT : null),
      }).add(box(0.02, y - 0.4, 0.02), DARK, { at: [x / 2, y / 2 - 0.1, z / 2], rot: [z / y, 0, -x / y], ink: false });
    return k.build();
  });

/** A bench, two dummies on it sharing a candyfloss. */
const bench = () =>
  cached('fairbench', () => {
    const k = new Kit(0.045)
      .add(box(2.2, 0.1, 0.6), 0x9a6a3e, { at: [0, 0.5, 0] })
      .add(box(2.2, 0.5, 0.08), 0x9a6a3e, { at: [0, 0.95, -0.3], rot: [-0.15, 0, 0] })
      .add(cyl(0.02, 0.02, 0.6, 4), WHITE, { at: [0.02, 1.35, 0.42], ink: false })
      .add(ball(0.3, 7, 5), PINK, { at: [0.02, 1.8, 0.42] });
    for (const s of [-1, 1]) k.add(box(0.1, 0.5, 0.5), DARK, { at: [s * 0.9, 0.25, 0], ink: false });
    dummy(k, [-0.5, 0.55, 0], 'sit', TEAL, 0.9);
    return dummy(k, [0.5, 0.55, 0], 'sit', RED, 0.9).build();
  });

function dress(C: Chunks, { seed, length, free, stand }: Dress): void {
  const rnd = new Prng(seed * 59 + 7);
  const far = length + 260;
  const strings: Placed[] = [];
  const balloons: Placed[] = [];
  const seats: Placed[] = [];
  for (const side of [-1, 1]) {
    for (let z = -16; z < far; z += SPAN)
      if (free(side * 20.6, z, 1)) strings.push({ z, m: stand(side * 20.6, z, 0, 0) });
    for (let z = 20 + rnd.float() * 20; z < far; z += 28 + rnd.float() * 42) {
      const near = rnd.float() < 0.6;
      const x = side * (near ? 15 + rnd.float() * 2.5 : 22.5 + rnd.float() * 5);
      if (!free(x, z, 1.7)) continue;
      if (rnd.float() < 0.55)
        balloons.push({ z, m: stand(x, z, 0, rnd.float() * 6), c: new THREE.Color(MIX[rnd.int(MIX.length)]) });
      else seats.push({ z, m: stand(x, z, 0, (side * Math.PI) / 2 + (rnd.float() - 0.5) * 0.5) });
    }
  }
  C.sliced(bulbs(), paintedMaterial(), strings);
  C.sliced(bunch(), paintedMaterial(), balloons);
  C.sliced(bench(), paintedMaterial(), seats);
}

export const park: ZonePack = {
  key: 'park',
  cars,
  rules: {
    wheel: { every: 300, x: [47, 55], r: 14, upright: true, s: [1, 1.15], facing: 'front' },
    coaster: { every: 330, x: [58, 64], r: 26, upright: true, s: [1, 1.05], facing: 'road' },
    tent: { every: 260, x: [46, 56], r: 13, upright: true, s: [0.95, 1.1], facing: 'road' },
    carousel: { every: 210, x: [38, 42], r: 7, upright: true, s: [1, 1.1], facing: 'road' },
    stall: { every: 54, x: [16, 16.8], r: 2.4, upright: true, s: [1, 1], facing: 'road', small: true },
  },
  models: { wheel, coaster, tent, carousel, stall },
  glow: { wheel: wheelGlow, carousel: () => ring(18, 6.7, 5.1), tent: () => ring(20, 12.4, 5), stall: stallGlow },
  rigs: { wheel: spinning, coaster: cart, carousel: merry },
  hazard: teacup,
  bare: (x) => Math.abs(x) > 14.6,
  dress,
};
