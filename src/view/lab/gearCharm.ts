// G11: the charm of a full set: four pieces of one set put its little model on the back of the ride, where the
// chase camera sees it. The dummy itself never changes. Built from parts and vertex-coloured like the back
// items (../wardrobeModels.ts), and lazy: only a save with a gear store that wears a set ever fetches this.
//
// A charm's frame: y = 0 the plate it stands on, about 0.4 m tall and 0.17 m to a side, front +z. MOUNTS says
// where that plate is on each ride (src/view/rides.ts), clear of the rider's back, so capes and wings stay free.

import * as THREE from 'three';
import { charmOf } from '../../lab/gear/stats';
import { storeOf, wornOf } from '../../lab/gear/store';
import type { SetId } from '../../lab/gear/table';
import type { Save } from '../../meta';
import { ball, type RiderView, rbox } from '../rider';
import { cached, Kit, kitMaterial } from '../toon';

const STEEL = 0x8c939c;
const DARK = 0x2c2f36;
const WHITE = 0xf6f6f0;

const cyl = (r1: number, r2: number, h: number, n = 14) => new THREE.CylinderGeometry(r1, r2, h, n);
const ring = (r: number, t: number) => new THREE.TorusGeometry(r, t, 6, 16);

const CHARMS: Record<SetId, (k: Kit) => void> = {
  // a guard's turning light on a two-tone foot
  guard: (k) => {
    k.add(rbox(0.3, 0.1, 0.22, 0.03), 0x2a4b8f, { at: [0, 0.07, 0] })
      .add(rbox(0.31, 0.03, 0.23, 0.01), WHITE, { at: [0, 0.075, 0], ink: false })
      .add(cyl(0.105, 0.115, 0.16), 0x3f8cff, { at: [0, 0.2, 0] })
      .add(ball(0.105, 14), 0x3f8cff, { at: [0, 0.28, 0] })
      .add(rbox(0.09, 0.11, 0.24, 0.02), 0xe4f2ff, { at: [0, 0.2, 0], ink: false });
  },
  // a pot with its lid up and a ladle in it
  kitchen: (k) => {
    k.add(cyl(0.15, 0.13, 0.2, 16), 0xd8432f, { at: [0, 0.12, 0] })
      .add(cyl(0.135, 0.135, 0.02, 16), 0xffc04a, { at: [0, 0.22, 0], ink: false })
      .add(rbox(0.44, 0.045, 0.09, 0.02), DARK, { at: [0, 0.17, 0] })
      .add(cyl(0.014, 0.014, 0.3, 8), STEEL, { at: [0.09, 0.32, 0], rot: [0, 0, -0.35] })
      .add(ball(0.05, 10), STEEL, { at: [0.145, 0.47, 0] })
      .add(ball(0.05, 10), WHITE, { at: [-0.05, 0.24, 0.05], ink: false })
      .add(ball(0.045, 10), 0x4caf50, { at: [-0.03, 0.24, -0.06], ink: false });
  },
  // the office mug, full to the brim, a pencil in it
  office: (k) => {
    k.add(cyl(0.13, 0.12, 0.27, 16), WHITE, { at: [0, 0.155, 0] })
      .add(cyl(0.134, 0.13, 0.07, 16), 0x2f9e8f, { at: [0, 0.17, 0], ink: false })
      .add(cyl(0.112, 0.112, 0.012, 16), 0x5a3520, { at: [0, 0.293, 0], ink: false })
      .add(ring(0.075, 0.022), WHITE, { at: [0.17, 0.16, 0] })
      .add(rbox(0.022, 0.24, 0.022, 0.008), 0xffc531, { at: [-0.05, 0.37, 0], rot: [0.1, 0, 0.25] })
      .add(ball(0.018, 6), 0xe8505b, { at: [-0.08, 0.49, 0.012], ink: false });
  },
  // a traffic cone with a lamp on its tip
  site: (k) => {
    k.add(rbox(0.3, 0.04, 0.3, 0.015), DARK, { at: [0, 0.03, 0] })
      .add(cyl(0.035, 0.12, 0.34, 14), 0xff7a1a, { at: [0, 0.22, 0] })
      .add(cyl(0.079, 0.098, 0.075, 14), WHITE, { at: [0, 0.2, 0], ink: false })
      .add(cyl(0.05, 0.066, 0.06, 14), WHITE, { at: [0, 0.31, 0], ink: false })
      .add(ball(0.05, 10), 0xffd23a, { at: [0, 0.42, 0] });
  },
  // a crash-test target on a spring, both sides painted
  lab: (k) => {
    for (let i = 0; i < 5; i++) k.add(ring(0.042, 0.013).rotateX(Math.PI / 2), STEEL, { at: [0, 0.03 + i * 0.032, 0] });
    k.add(cyl(0.09, 0.1, 0.03), DARK, { at: [0, 0.015, 0] })
      .add(cyl(0.15, 0.15, 0.04, 20).rotateX(Math.PI / 2), 0xffc531, { at: [0, 0.33, 0] })
      .decal(0.12, 0xffc531, { at: [0, 0.33, 0.026] })
      .decal(0.12, 0xffc531, { at: [0, 0.33, -0.026], rot: [0, Math.PI, 0] });
  },
};

/** Where the plate sits on each ride (C.VEHICLES order), and the foot under it: its middle and its size. */
interface Mount {
  at: [number, number, number];
  foot?: { at: [number, number, number]; size: [number, number, number] };
}
export const MOUNTS: readonly Mount[] = [
  // kick scooter: a rack over the end of the rear mudguard
  { at: [0, 0.42, -0.58], foot: { at: [0, 0.36, -0.54], size: [0.07, 0.12, 0.07] } },
  // shopping cart: a rack behind the footboard
  { at: [0, 0.3, -0.42], foot: { at: [0, 0.24, -0.31], size: [0.1, 0.06, 0.28] } },
  // office chair: a shelf under the backrest
  { at: [0, 0.6, -0.52], foot: { at: [0, 0.56, -0.4], size: [0.1, 0.05, 0.3] } },
  // mobility scooter: the end of the tub, clear of the flag
  { at: [0.1, 0.42, -0.66], foot: { at: [0.1, 0.36, -0.58], size: [0.12, 0.07, 0.26] } },
  // toilet rocket: astride the booster
  { at: [0, 0.4, -0.64], foot: { at: [0, 0.38, -0.64], size: [0.16, 0.06, 0.2] } },
  // jet bathtub: on top of the engine
  { at: [0, 0.88, -0.92], foot: { at: [0, 0.85, -0.92], size: [0.16, 0.08, 0.2] } },
  // G17. ride-on mower: behind the seat back
  { at: [0, 0.62, -0.6], foot: { at: [0, 0.58, -0.5], size: [0.1, 0.05, 0.3] } },
  // bellhop's cart: the back edge of the deck, behind the dummy's feet
  { at: [0, 0.3, -0.44], foot: { at: [0, 0.24, -0.42], size: [0.14, 0.06, 0.2] } },
  // hospital bed: a shelf on the head board, clear of the drip
  { at: [-0.18, 0.84, -0.84], foot: { at: [-0.18, 0.8, -0.8], size: [0.12, 0.05, 0.2] } },
  // bumper car: on the back of the rubber ring
  { at: [0, 0.44, -0.72], foot: { at: [0, 0.4, -0.66], size: [0.14, 0.06, 0.2] } },
  // blown-up duck: the end of the deck, under the tail
  { at: [0, 0.27, -0.82], foot: { at: [0, 0.22, -0.7], size: [0.12, 0.05, 0.34] } },
  // test sled: over the thruster
  { at: [0, 0.7, -0.86], foot: { at: [0, 0.66, -0.8], size: [0.12, 0.07, 0.24] } },
];

/** The charm on its mount, in the ride's own frame. */
export function makeCharm(set: SetId, ride: number): THREE.Object3D {
  const m = MOUNTS[ride] ?? MOUNTS[0];
  const g = new THREE.Group();
  const kit = (key: string, fill: (k: Kit) => void) => {
    const o = new THREE.Mesh(
      cached(key, () => {
        const k = new Kit(0.018);
        fill(k);
        return k.build();
      }),
      kitMaterial(),
    );
    g.add(o);
    return o;
  };
  kit(`charm:${set}`, CHARMS[set]).position.set(...m.at);
  kit(`charm-foot:${MOUNTS.indexOf(m)}`, (k) => {
    k.add(rbox(0.24, 0.03, 0.22, 0.01), DARK, { at: [m.at[0], m.at[1] - 0.005, m.at[2]] });
    if (m.foot) k.add(rbox(...m.foot.size, 0.02), DARK, { at: m.foot.at });
  });
  return g;
}

/** Hang the charm of the save's gear on the rider's ride; nothing without four of a set. */
export function hang(rv: RiderView, save: Save): void {
  const set = charmOf(wornOf(storeOf(save)));
  // the ride leans with the body: the group the torso's own group stands in
  if (set) rv.torso.parent?.parent?.add(makeCharm(set, rv.vehicle));
}
