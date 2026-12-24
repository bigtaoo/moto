// The five weapons the licence classes open (G17, src/sim/arms.ts), in code: held at the origin and pointing +z, as
// makeWeapon (./rider) has them. In a chunk of their own (./armPack) with what they do in a race (./armFx).

import * as THREE from 'three';
import type { NewArm } from '../sim/arms';
import type { World } from '../sim/world';
import { ArmFx, type Stage } from './armFx';
import { ball, rbox } from './rider';
import type { Kit } from './toon';

const ALONG: [number, number, number] = [Math.PI / 2, 0, 0];
const pole = (r: number, len: number, r2 = r) => new THREE.CylinderGeometry(r2, r, len, 10);

/** A drain plunger: a turned handle and a red rubber cup, open end first. */
function plunger(k: Kit): void {
  k.add(pole(0.032, 0.72), 0xd9a25a, { at: [0, 0, 0.32], rot: ALONG })
    .add(ball(0.045, 8), 0xd9a25a, { at: [0, 0, -0.04] })
    .add(pole(0.07, 0.1, 0.05), 0x9c2320, { at: [0, 0, 0.68], rot: [-Math.PI / 2, 0, 0] })
    .add(ball(0.2, 14), 0xd2342c, { at: [0, 0, 0.82], scale: [1, 1, 0.72] })
    .add(new THREE.CylinderGeometry(0.235, 0.2, 0.1, 16), 0xd2342c, { at: [0, 0, 0.94], rot: ALONG })
    .add(new THREE.CircleGeometry(0.19, 16), 0x5c1512, { at: [0, 0, 0.993], ink: false });
}

/** A baguette, end in the fist: golden, pointed, four pale slashes across the crust. */
function baguette(k: Kit): void {
  k.add(ball(0.12, 14), 0xd9923e, { at: [0, 0, 0.6], scale: [0.95, 0.82, 6.1] });
  k.add(ball(0.115, 12), 0xe8ad58, { at: [0, 0.018, 0.6], scale: [0.8, 0.8, 5.6], ink: false });
  for (const z of [0.22, 0.45, 0.68, 0.92])
    k.add(rbox(0.13, 0.02, 0.05, 0.01), 0xfff0cc, {
      at: [0, 0.105 - Math.abs(z - 0.58) * 0.06, z],
      rot: [0, 0.75, 0],
      ink: false,
    });
}

/** An inflatable hammer: a fat striped head with a bung in it, on a fat handle. */
function hammer(k: Kit): void {
  k.add(pole(0.06, 0.8, 0.075), 0x2f7fe0, { at: [0, 0, 0.34], rot: ALONG })
    .add(ball(0.085, 10), 0x2f7fe0, { at: [0, 0, -0.06] })
    .add(new THREE.CylinderGeometry(0.25, 0.25, 0.42, 16), 0xffd42e, { at: [0, 0, 0.92] })
    .add(new THREE.CylinderGeometry(0.262, 0.262, 0.12, 16), 0xf0453a, { at: [0, 0, 0.92], ink: false });
  for (const s of [-1, 1])
    k.add(ball(0.29, 14), 0xf0453a, { at: [0, s * 0.3, 0.92], scale: [1, 0.42, 1] }).add(ball(0.2, 10), 0xff8a78, {
      at: [0, s * 0.385, 0.92],
      scale: [1, 0.25, 1],
      ink: false,
    });
  k.add(pole(0.03, 0.05), 0xffffff, { at: [0, 0, 1.19], rot: ALONG });
}

/** A string mop, long, its strands splayed and hanging. */
function mop(k: Kit): void {
  k.add(pole(0.03, 1.3), 0x3a86d8, { at: [0, 0, 0.5], rot: ALONG })
    .add(ball(0.042, 8), 0xf4f4f0, { at: [0, 0, -0.16] })
    .add(rbox(0.2, 0.1, 0.12, 0.04), 0xe8503a, { at: [0, 0, 1.16] });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const [x, y] = [Math.cos(a), Math.sin(a)];
    k.add(new THREE.CapsuleGeometry(0.036, 0.3, 3, 6), i % 3 ? 0xf2eedc : 0xc9d6d8, {
      at: [x * 0.13, y * 0.09 - 0.05, 1.33],
      rot: [Math.PI / 2 - y * 0.42 + 0.2, 0, -x * 0.5],
      ink: i % 2 === 0,
    });
  }
}

/** A warning sign torn out of the verge, post, bolts and a clod of earth and all. */
function sign(k: Kit): void {
  k.add(pole(0.036, 1.12), 0x9aa4ae, { at: [0, 0, 0.42], rot: ALONG }).add(ball(0.1, 8), 0x6b4a30, {
    at: [0, 0, -0.18],
    scale: [1, 0.9, 1.1],
  });
  const q = Math.PI / 4;
  k.add(rbox(0.56, 0.035, 0.56, 0.015), 0x23252b, { at: [0, 0.03, 1.12], rot: [0, q, 0] }).add(
    rbox(0.5, 0.045, 0.5, 0.015),
    0xffc820,
    { at: [0, 0.03, 1.12], rot: [0, q, 0], ink: false },
  );
  for (const s of [-1, 1])
    k.add(rbox(0.075, 0.02, 0.24, 0.008), 0x23252b, { at: [0, 0.03 + s * 0.026, 1.18], ink: false }).add(
      new THREE.CylinderGeometry(0.045, 0.045, 0.02, 10),
      0x23252b,
      { at: [0, 0.03 + s * 0.026, 0.97], ink: false },
    );
}

const MADE: Record<NewArm, (k: Kit) => void> = { plunger, baguette, hammer, mop, sign };

/** Adds weapon `kind` to `k`. */
export const kit = (kind: NewArm, k: Kit): void => MADE[kind](k);

/** Their effects in one race. */
export const armFx = (w: World, on: Stage): ArmFx => new ArmFx(w, on);
