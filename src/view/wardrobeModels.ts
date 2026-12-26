// S14: the new hats and the back items, built from parts and vertex-coloured like the first seven hats
// (hats.ts) and the rivals' looks (looks.ts). Lazy: loading this adds the hats' builders to hats.ts and
// pushes the new things onto src/shop.ts' lists (through ../wardrobeMore). The race gets it with the rivals'
// chunk (rivalsLoad.ts); the garage, the title's dummy, the launch and the podium import it themselves.
//
// A hat's frame: y = 0 the crown of the head, the head's centre at y = -0.17, front +z (hats.ts).
// A back item's frame is the torso's: the head's centre at (0, 0.76, 0), the shoulders at (+-0.27, 0.46),
// the back at z = -0.15 (looks.ts).

import * as THREE from 'three';
import '../wardrobeMore';
import { MORE_HATS } from './hats';
import { rbox, ball } from './rider';
import type { RiderView } from './rider';
import { Kit, cached, kitMaterial } from './toon';

const cyl = (r1: number, r2: number, h: number, n = 14) => new THREE.CylinderGeometry(r1, r2, h, n);
const cone = (r: number, h: number, n = 12) => new THREE.ConeGeometry(r, h, n);
const ring = (r: number, t: number, n = 16) => new THREE.TorusGeometry(r, t, 5, n).rotateX(Math.PI / 2);

const HAT_PARTS: Record<string, (k: Kit) => void> = {
  beanie: (k) => {
    k.add(ball(0.2, 14).scale(1, 0.8, 1.02), 0x2fa86a, { at: [0, -0.06, 0] })
      .add(ring(0.19, 0.035), 0xf6f6f0, { at: [0, -0.1, 0], ink: false })
      .add(ball(0.06, 10), 0xf6f6f0, { at: [0, 0.11, 0] });
  },
  chef: (k) => {
    k.add(cyl(0.17, 0.17, 0.12, 16), 0xfafaf6, { at: [0, 0.02, 0] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      k.add(ball(0.11, 10), 0xfafaf6, { at: [Math.sin(a) * 0.1, 0.18, Math.cos(a) * 0.1] });
    }
    k.add(ball(0.12, 10), 0xfafaf6, { at: [0, 0.24, 0] });
  },
  pirate: (k) => {
    k.add(ball(0.2, 14).scale(1, 0.5, 1), 0x1d1d24, { at: [0, -0.03, 0] })
      .add(rbox(0.56, 0.16, 0.12, 0.04), 0x1d1d24, { at: [0, 0.07, 0.02], rot: [0, 0, 0] })
      .add(rbox(0.5, 0.025, 0.02, 0.01), 0xd4af37, { at: [0, 0.0, 0.09], ink: false })
      .add(ball(0.035), 0xf6f6f0, { at: [0, 0.08, 0.09], ink: false })
      .add(rbox(0.07, 0.02, 0.012, 0.005), 0xf6f6f0, { at: [0, 0.03, 0.09], rot: [0, 0, 0.6], ink: false })
      .add(rbox(0.07, 0.02, 0.012, 0.005), 0xf6f6f0, { at: [0, 0.03, 0.09], rot: [0, 0, -0.6], ink: false });
  },
  propeller: (k) => {
    k.add(ball(0.19, 14).scale(1, 0.55, 1.02), 0xe23b3b, { at: [0, -0.03, 0] })
      .add(
        ball(0.19, 14)
          .scale(1, 0.55, 1.02)
          .rotateY(Math.PI / 2),
        0xf4d23c,
        { at: [0, -0.029, 0], ink: false },
      )
      .add(cyl(0.012, 0.012, 0.12, 6), 0x34343c, { at: [0, 0.1, 0], ink: false })
      .add(rbox(0.42, 0.015, 0.07, 0.01), 0x2f6fd8, { at: [0, 0.16, 0], rot: [0.25, 0.4, 0] })
      .add(ball(0.03), 0x34343c, { at: [0, 0.165, 0], ink: false });
  },
  wizard: (k) => {
    k.add(cyl(0.3, 0.3, 0.025, 20), 0x3b2a8a, { at: [0, -0.01, 0] })
      .add(cone(0.16, 0.5, 14), 0x3b2a8a, { at: [0, 0.24, -0.03], rot: [-0.25, 0, 0] })
      .add(cone(0.06, 0.12, 8), 0x3b2a8a, { at: [0, 0.5, -0.12], rot: [-0.9, 0, 0] });
    for (const [x, y, z] of [
      [0.1, 0.12, 0.1],
      [-0.08, 0.26, 0.07],
      [0.04, 0.36, 0.02],
    ])
      k.add(ball(0.03, 6), 0xf4d23c, { at: [x, y, z], ink: false });
  },
  fez: (k) => {
    k.add(cyl(0.12, 0.15, 0.2, 14), 0xc8322a, { at: [0, 0.06, 0] })
      .add(cyl(0.008, 0.008, 0.12, 4), 0x1d1d24, { at: [0.06, 0.12, 0], rot: [0, 0, -1.1], ink: false })
      .add(ball(0.03, 6).scale(1, 1.6, 1), 0x1d1d24, { at: [0.12, 0.08, 0], ink: false });
  },
  mohawk: (k) => {
    for (let i = 0; i < 6; i++)
      k.add(cone(0.05, 0.28 - Math.abs(i - 2.5) * 0.04, 6), i % 2 ? 0xff4fd8 : 0x39ff88, {
        at: [0, 0.08, 0.15 - i * 0.065],
        rot: [-0.3 + i * 0.12, 0, 0],
      });
  },
  duck: (k) => {
    k.add(ball(0.13, 12), 0xffd84a, { at: [0, 0.08, -0.02] })
      .add(ball(0.09, 12), 0xffd84a, { at: [0, 0.24, 0.07] })
      .add(rbox(0.1, 0.03, 0.1, 0.012), 0xf2801e, { at: [0, 0.23, 0.17] })
      .add(ball(0.018), 0x111111, { at: [0.05, 0.27, 0.13], ink: false })
      .add(ball(0.018), 0x111111, { at: [-0.05, 0.27, 0.13], ink: false })
      .add(cone(0.05, 0.08, 6), 0xffd84a, { at: [0, 0.12, -0.15], rot: [-1.2, 0, 0] });
  },
  antlers: (k) => {
    k.add(rbox(0.36, 0.035, 0.06, 0.015), 0x6a4a2a, { at: [0, -0.02, 0] });
    for (const s of [-1, 1]) {
      k.add(cyl(0.02, 0.025, 0.3, 6), 0x9a6a3a, { at: [s * 0.15, 0.12, 0], rot: [0, 0, -s * 0.5] })
        .add(cyl(0.016, 0.02, 0.14, 6), 0x9a6a3a, { at: [s * 0.24, 0.22, 0.04], rot: [0.4, 0, s * 0.4] })
        .add(cyl(0.016, 0.02, 0.14, 6), 0x9a6a3a, { at: [s * 0.18, 0.3, -0.02], rot: [-0.3, 0, s * 0.2] });
    }
    // and the red nose that goes with them
    k.add(ball(0.06, 8), 0xe23b3b, { at: [0, -0.15, 0.2], ink: false });
  },
  jester: (k) => {
    k.add(ball(0.2, 14).scale(1, 0.6, 1), 0x7a3cff, { at: [0, -0.04, 0] });
    for (const [s, c] of [
      [-1, 0xe23b3b],
      [0, 0xf4d23c],
      [1, 0x2fa86a],
    ] as const) {
      k.add(cone(0.06, 0.32, 8), c, {
        at: [s * 0.15, 0.1, s === 0 ? -0.05 : 0],
        rot: [s === 0 ? -0.6 : 0, 0, -s * 1.1],
      }).add(ball(0.04, 8), 0xf4d23c, { at: [s * 0.3, s === 0 ? 0.22 : 0.18, s === 0 ? -0.2 : 0] });
    }
  },
  plunger: (k) => {
    k.add(ball(0.12, 12).scale(1, 0.6, 1), 0xd23c3c, { at: [0, 0.0, 0] }).add(cyl(0.025, 0.025, 0.42, 8), 0xc89a5a, {
      at: [0, 0.24, 0],
      rot: [0.12, 0, 0.08],
    });
  },
  halo: (k) => {
    k.add(ring(0.17, 0.03, 20), 0xffe066, { at: [0, 0.18, 0], ink: false }).add(ring(0.17, 0.012, 20), 0xfff6c8, {
      at: [0, 0.2, 0],
      ink: false,
    });
  },
  astro: (k) => {
    k.add(ball(0.29, 16), 0xf4f4f6, { at: [0, -0.17, 0] })
      .add(ball(0.24, 14).scale(1, 0.8, 0.6), 0x1a2a4a, { at: [0, -0.15, 0.12], ink: false })
      .add(ball(0.05, 8).scale(1, 0.6, 0.4), 0x8fd8ff, { at: [0.07, -0.08, 0.27], ink: false })
      .add(ring(0.22, 0.03), 0xd4af37, { at: [0, -0.38, 0] })
      .add(cyl(0.012, 0.012, 0.14, 6), 0xc8ccd4, { at: [0.12, 0.13, -0.05], rot: [0, 0, -0.3], ink: false })
      .add(ball(0.025), 0xe23b3b, { at: [0.15, 0.2, -0.05], ink: false });
  },
  // G04: the three the dummy's level gives (LEVEL_HATS in src/wardrobe.ts)
  hardhat: (k) => {
    k.add(ball(0.27, 16).scale(1, 0.72, 1.08), 0xffc21a, { at: [0, -0.09, 0] })
      .add(cyl(0.29, 0.31, 0.03, 18), 0xffc21a, { at: [0, -0.12, 0.03] })
      .add(rbox(0.07, 0.05, 0.44, 0.02), 0xe09a00, { at: [0, 0.1, 0], ink: false })
      .add(rbox(0.13, 0.09, 0.03, 0.01), 0xffffff, { at: [0, 0.01, 0.275], rot: [-0.3, 0, 0], ink: false });
  },
  beacon: (k) => {
    k.add(cyl(0.21, 0.24, 0.08, 16), 0x23272e, { at: [0, 0, 0] })
      .add(cyl(0.14, 0.16, 0.2, 14), 0xff8a00, { at: [0, 0.13, 0] })
      .add(ball(0.14, 12).scale(1, 0.6, 1), 0xffa733, { at: [0, 0.23, 0] })
      .add(rbox(0.17, 0.12, 0.02, 0.008), 0xfff3c4, { at: [0, 0.14, 0.145], ink: false })
      .add(rbox(0.17, 0.12, 0.02, 0.008), 0xfff3c4, { at: [0, 0.14, -0.145], ink: false });
  },
  laurel: (k) => {
    // open at the brow, the leaves in pairs from the back of the head round to the front
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const a = side * (Math.PI - 0.12 - i * 0.44);
        const [x, z] = [Math.sin(a) * 0.27, Math.cos(a) * 0.27];
        k.add(ball(0.085, 8).scale(0.42, 0.95, 0.3), i % 2 ? 0xffd84a : 0xf2b705, {
          at: [x, -0.08 + i * 0.014, z],
          rot: [0, a, side * -0.55],
        });
      }
    }
    k.add(ring(0.25, 0.018), 0xc98f00, { at: [0, -0.12, 0], ink: false }).add(ball(0.04, 8), 0xe23b3b, {
      at: [0, -0.1, -0.29],
    });
  },
  // G08: the six the sponsors give (SPONSOR_HATS in src/wardrobe.ts), each one's goods worn on the head
  tape: (k) => {
    // on its side, the end hanging loose over one ear
    k.add(cyl(0.29, 0.29, 0.17, 22), 0xb9bcc0, { at: [0, 0.02, 0], rot: [0.06, 0, -0.1] })
      .add(cyl(0.17, 0.17, 0.02, 18), 0xc99a5b, { at: [-0.008, 0.108, 0], rot: [0.06, 0, -0.1], ink: false })
      .add(cyl(0.13, 0.13, 0.02, 16), 0x2b2b2b, { at: [-0.009, 0.115, 0], rot: [0.06, 0, -0.1], ink: false })
      .add(rbox(0.02, 0.26, 0.15, 0.006), 0xd4d7da, { at: [0.3, -0.13, 0], rot: [0, 0, 0.12] });
  },
  dented: (k) => {
    // a crash helmet: shell, stripe, the dark of the opening in front and a peak over it
    k.add(ball(0.29, 18).scale(1, 0.86, 1.06), 0xd7263d, { at: [0, -0.1, -0.01] })
      .add(
        ring(0.285, 0.03, 24)
          .rotateZ(Math.PI / 2)
          .scale(1.7, 0.87, 1.06),
        0xffffff,
        {
          at: [0, -0.1, -0.01],
          ink: false,
        },
      )
      .add(rbox(0.42, 0.13, 0.12, 0.04), 0x2b2f38, { at: [0, -0.14, -0.26], ink: false })
      .add(rbox(0.44, 0.03, 0.17, 0.012), 0xffffff, { at: [0, -0.04, -0.33], rot: [-0.15, 0, 0] })
      .add(ball(0.1, 10).scale(1, 0.35, 1), 0x8f1526, { at: [0.17, 0.09, 0.07], rot: [0, 0, -0.75], ink: false });
    // two plasters crossed over the dent
    for (const r of [-0.6, 0.6])
      k.add(rbox(0.2, 0.012, 0.05, 0.005), 0xf3cf9b, { at: [0.185, 0.118, 0.075], rot: [0, r, -0.75], ink: false });
  },
  brolly: (k) => {
    k.add(cyl(0.015, 0.015, 0.4, 8), 0x5b6770, { at: [0, 0.18, 0] });
    k.add(cyl(0.22, 0.24, 0.05, 16), 0x2f4858, { at: [0, -0.02, 0] });
    // eight panels of two colours, a real umbrella's
    for (let i = 0; i < 8; i++)
      k.add(
        new THREE.ConeGeometry(0.44, 0.2, 2, 1, false, (i * Math.PI) / 4, Math.PI / 4),
        i % 2 ? 0xf4efe1 : 0x86bbd8,
        {
          at: [0, 0.4, 0],
          ink: false,
        },
      );
    k.add(ball(0.03, 8), 0xffd84a, { at: [0, 0.52, 0] });
  },
  noodles: (k) => {
    k.add(cyl(0.32, 0.16, 0.2, 20), 0xd9402b, { at: [0, 0.06, 0] })
      .add(cyl(0.322, 0.31, 0.03, 20), 0xfff1c9, { at: [0, 0.155, 0], ink: false })
      .add(cyl(0.28, 0.28, 0.02, 20), 0xf6a63a, { at: [0, 0.17, 0], ink: false });
    for (const [x, z, r] of [
      [-0.08, 0.04, 0.12],
      [0.09, -0.05, 0.13],
      [0.02, 0.12, 0.09],
    ])
      k.add(ring(r, 0.025, 14), 0xffe08a, { at: [x, 0.195, z], ink: false });
    // one that got away, and the chopsticks
    k.add(cyl(0.02, 0.02, 0.24, 6), 0xffe08a, { at: [-0.31, 0.07, 0.08], rot: [0, 0, 0.12], ink: false });
    for (const z of [-0.03, 0.05])
      k.add(cyl(0.013, 0.02, 0.5, 6), 0x7a4a24, { at: [0.2, 0.32, z], rot: [z * 2, 0, -0.75], ink: false });
  },
  nut: (k) => {
    k.add(cyl(0.32, 0.32, 0.17, 6), 0x8d98a3, { at: [0, 0.05, 0], rot: [0.08, 0.3, 0.06] })
      .add(ring(0.2, 0.03, 18), 0xc8d0d8, { at: [0, 0.135, 0.008], rot: [0.08, 0, 0.06], ink: false })
      .add(cyl(0.17, 0.17, 0.02, 18), 0x2b2f36, { at: [0, 0.137, 0.008], rot: [0.08, 0, 0.06], ink: false })
      .add(ball(0.07, 8).scale(1, 0.3, 1), 0x9a4a22, { at: [0.2, 0.13, 0.15], ink: false });
  },
  foam: (k) => {
    k.add(rbox(0.52, 0.34, 0.5, 0.07), 0xff8fc7, { at: [0, 0.12, 0], rot: [0.05, 0.22, -0.05] });
    // the holes, on top and in front
    for (const [x, y, z] of [
      [-0.12, 0.293, 0.08],
      [0.1, 0.285, -0.1],
      [0.02, 0.29, 0.14],
      [-0.08, 0.14, 0.262],
      [0.14, 0.06, 0.235],
      [0.02, 0.2, 0.25],
    ])
      k.add(ball(0.035, 8).scale(1, y > 0.25 ? 0.3 : 1, y > 0.25 ? 1 : 0.3), 0xd45f9d, { at: [x, y, z], ink: false });
  },
};
for (const [kind, parts] of Object.entries(HAT_PARTS)) MORE_HATS.set(kind, parts);

function buildBack(kind: string): THREE.BufferGeometry {
  const k = new Kit(0.018);
  switch (kind) {
    case 'cape':
      k.add(rbox(0.5, 0.06, 0.12, 0.03), 0x9a1f2a, { at: [0, 0.52, -0.08] }).add(
        rbox(0.56, 0.78, 0.03, 0.012),
        0xc8322a,
        { at: [0, 0.18, -0.28], rot: [0.32, 0, 0] },
      );
      break;
    case 'flag':
      k.add(cyl(0.02, 0.02, 1.05, 6), 0x9aa2ac, { at: [0.14, 0.72, -0.22], rot: [-0.15, 0, -0.08] })
        .add(rbox(0.36, 0.22, 0.02, 0.008), 0xf4d23c, { at: [0.33, 1.1, -0.3], rot: [-0.15, 0.1, -0.08] })
        .add(rbox(0.36, 0.07, 0.022, 0.006), 0xe23b3b, { at: [0.33, 1.1, -0.3], rot: [-0.15, 0.1, -0.08], ink: false })
        .add(ball(0.035), 0xd4af37, { at: [0.18, 1.24, -0.3] });
      break;
    case 'guitar':
      k.add(ball(0.17, 12).scale(1, 1, 0.35), 0xd8742a, { at: [-0.04, 0.2, -0.24], rot: [0, 0, 0.6] })
        .add(ball(0.13, 12).scale(1, 1, 0.35), 0xd8742a, { at: [0.08, 0.38, -0.24], rot: [0, 0, 0.6] })
        .add(ball(0.05, 8).scale(1, 1, 0.3), 0x1d1d24, { at: [0.03, 0.3, -0.29], ink: false })
        .add(rbox(0.05, 0.5, 0.03, 0.01), 0x4a3020, { at: [0.25, 0.64, -0.24], rot: [0, 0, 0.6] })
        .add(rbox(0.08, 0.1, 0.035, 0.012), 0x1d1d24, { at: [0.42, 0.88, -0.24], rot: [0, 0, 0.6] })
        .add(rbox(0.5, 0.04, 0.02, 0.008), 0x1d1d24, { at: [0, 0.4, -0.15], rot: [0, 0, -0.75], ink: false });
      break;
    case 'balloon':
      k.add(cyl(0.006, 0.006, 0.9, 4), 0xf6f6f0, { at: [0.1, 0.95, -0.24], rot: [-0.12, 0, -0.1], ink: false })
        .add(ball(0.24, 14).scale(1, 1.18, 1), 0xff4f8a, { at: [0.15, 1.6, -0.32] })
        .add(ball(0.06, 8).scale(1, 0.5, 1), 0xff4f8a, { at: [0.14, 1.3, -0.3] })
        .add(ball(0.05, 8), 0xffd0e0, { at: [0.08, 1.72, -0.12], ink: false });
      break;
    case 'shell':
      k.add(ball(0.36, 16).scale(1, 1.1, 0.5), 0x2f8a4a, { at: [0, 0.28, -0.26] });
      for (const [x, y] of [
        [0, 0.3],
        [-0.17, 0.45],
        [0.17, 0.45],
        [-0.17, 0.12],
        [0.17, 0.12],
        [0, 0.6],
      ])
        k.add(cyl(0.08, 0.08, 0.02, 6).rotateX(Math.PI / 2), 0x8ad06a, { at: [x, y, -0.43], ink: false });
      k.add(
        ring(0.36, 0.03, 20)
          .rotateX(Math.PI / 2)
          .scale(1, 1.1, 1),
        0xe0c890,
        { at: [0, 0.28, -0.24], ink: false },
      );
      break;
    case 'wings':
      for (const s of [-1, 1])
        for (let i = 0; i < 3; i++)
          k.add(ball(0.2, 10).scale(1.6 - i * 0.3, 0.35, 0.12), i % 2 ? 0xffe9a8 : 0xfaf8f0, {
            at: [s * (0.32 + i * 0.06), 0.62 - i * 0.14, -0.26 - i * 0.02],
            rot: [0, s * 0.35, s * (0.5 + i * 0.1)],
          });
      k.add(ball(0.06, 8), 0xffe066, { at: [0, 0.48, -0.2] });
      break;
    case 'jetpack':
      k.add(rbox(0.36, 0.18, 0.08, 0.03), 0x34343c, { at: [0, 0.4, -0.2] });
      for (const s of [-1, 1])
        k.add(cyl(0.09, 0.09, 0.5, 12), 0xc8ccd4, { at: [s * 0.12, 0.34, -0.3] })
          .add(ball(0.09, 12).scale(1, 0.6, 1), 0xe23b3b, { at: [s * 0.12, 0.6, -0.3] })
          .add(cyl(0.05, 0.08, 0.1, 10), 0x34343c, { at: [s * 0.12, 0.05, -0.3] })
          .add(cone(0.07, 0.24, 10).rotateX(Math.PI), 0xff8a1e, { at: [s * 0.12, -0.12, -0.3], ink: false })
          .add(cone(0.035, 0.14, 8).rotateX(Math.PI), 0xfff0a0, { at: [s * 0.12, -0.08, -0.3], ink: false });
      break;
    default:
      break;
  }
  return k.build();
}

/** A back item, or null for none (or a name this chunk does not know). */
export function makeBack(kind: string): THREE.Object3D | null {
  if (!BACK_KINDS.includes(kind)) return null;
  return new THREE.Mesh(
    cached(`back:${kind}`, () => buildBack(kind)),
    kitMaterial(),
  );
}
const BACK_KINDS = ['cape', 'flag', 'guitar', 'balloon', 'shell', 'wings', 'jetpack'];

/** Put a back item on a rider, in its torso's frame. The tumbling ragdoll goes without it, as it does without
 * the rivals' body pieces (looks.ts). */
export function wearBack(rv: RiderView, kind: string): void {
  const o = makeBack(kind);
  if (o) rv.torso.add(o);
}
