// The licence classes' six rides (G17, docs/养成系统方案.md §5.3), built as rides.ts builds the career's: rounded
// parts in one kit, the player's paint where it has paint. Lazy (./ridePack), so none of it is on the first screen.

import * as THREE from 'three';
import type { World } from '../sim/world';
import type { Fx } from './fx';
import { Kit } from './toon';
import { INK_W, TARGET, rbox, ball } from './rider';
import { RideFx } from './rideFx';

type At = [number, number, number];
export interface Built {
  kit: Kit;
  /** The hip height of a seat, or null to stand on a deck (feet at 0.23, hands on a bar at 1.18 by 0.5). */
  seat: number | null;
  /** Sat with the legs straight out. */
  flat: boolean;
}

const TYRE = 0x232327;
const HUB = 0xd8c23a;
const STEEL = 0x8c939c;
const BRASS = 0xd4b04a;
const GRASS = 0x6cc04a;
const SHEET = 0xf4f6f4;
const YELLOW = 0xffd23a;
const BEAK = 0xff8a2a;
const DARK = 0x2a2a30;
const LAMP = 0xfff4c0;

/** A kit with the few parts every ride is made of. */
class Shop {
  readonly k = new Kit(INK_W);
  box(w: number, h: number, d: number, color: number, at: At, rot: At = [0, 0, 0], r?: number): this {
    this.k.add(r === undefined ? rbox(w, h, d) : rbox(w, h, d, r), color, { at, rot });
    return this;
  }
  /** A small part with no outline of its own. */
  dot(w: number, h: number, d: number, color: number, at: At, rot: At = [0, 0, 0]): this {
    this.k.add(rbox(w, h, d, Math.min(w, h, d) * 0.4), color, { at, rot, ink: false });
    return this;
  }
  wheel(x: number, z: number, r: number, w: number, hub = HUB): this {
    this.k
      .add(new THREE.CylinderGeometry(r, r, w, 14).rotateZ(Math.PI / 2), TYRE, { at: [x, r, z] })
      .add(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w * 1.06, 10).rotateZ(Math.PI / 2), hub, {
        at: [x, r, z],
        ink: false,
      });
    return this;
  }
  pole(r: number, a: At, b: At, color = STEEL): this {
    const from = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(from);
    const len = d.length();
    const geo = new THREE.CylinderGeometry(r, r, len, 6);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    const m = from.addScaledVector(d, 0.5);
    this.k.add(geo, color, { at: [m.x, m.y, m.z] });
    return this;
  }
  /** A steering wheel on a column, where a seated dummy's fists are. */
  helm(y: number, z: number, color = DARK): this {
    this.pole(0.028, [0, y - 0.3, z + 0.18], [0, y, z], STEEL);
    this.k.add(new THREE.TorusGeometry(0.17, 0.026, 6, 16).rotateX(Math.PI / 2), color, {
      at: [0, y, z],
      rot: [-0.9, 0, 0],
    });
    return this;
  }
  case(w: number, h: number, d: number, color: number, at: At, yaw = 0): this {
    const [x, y, z] = at;
    this.box(w, h, d, color, at, [0, yaw, 0], 0.05);
    this.dot(w * 1.01, h * 0.14, d * 1.02, DARK, [x, y, z], [0, yaw, 0]);
    this.dot(w * 0.3, 0.05, 0.05, DARK, [x, y + h / 2 + 0.02, z], [0, yaw, 0]);
    return this;
  }
}

/** A ride-on mower: a bonnet, big back wheels, the cutting deck hung between, and the side chute. */
function mower(s: Shop, ride: number): number {
  s.box(0.52, 0.34, 0.72, ride, [0, 0.55, 0.78], [0.06, 0, 0], 0.12)
    .box(0.44, 0.24, 0.06, DARK, [0, 0.52, 1.14], [0, 0, 0], 0.02)
    .box(0.56, 0.16, 1.1, ride, [0, 0.36, 0.05], [0, 0, 0], 0.06)
    .box(0.44, 0.1, 0.4, DARK, [0, 0.5, -0.12], [0, 0, 0], 0.04)
    .box(0.42, 0.42, 0.1, DARK, [0, 0.76, -0.36], [-0.12, 0, 0], 0.05);
  for (const x of [-0.16, 0.16])
    s.k.add(new THREE.CircleGeometry(0.055, 10), LAMP, { at: [x, 0.62, 1.176], ink: false });
  for (const y of [0.45, 0.51, 0.57]) s.dot(0.34, 0.018, 0.02, STEEL, [0, y - 0.02, 1.172]);
  // the back mudguards and wheels
  for (const x of [-0.42, 0.42]) {
    s.wheel(x, -0.34, 0.27, 0.2).box(0.24, 0.07, 0.5, ride, [x, 0.58, -0.34], [0, 0, 0], 0.03);
    s.wheel(x * 0.82, 0.86, 0.16, 0.14);
  }
  // the deck, its chute, and what it has been eating
  s.k.add(new THREE.CylinderGeometry(0.46, 0.5, 0.16, 18), BEAK, { at: [0, 0.2, 0.28] });
  s.box(0.34, 0.1, 0.3, DARK, [0.58, 0.2, 0.22], [0, 0, -0.25], 0.03);
  for (const [x, y, z, a] of [
    [0.74, 0.17, 0.2, 0.5],
    [0.7, 0.2, 0.3, -0.4],
    [0.78, 0.13, 0.12, 0.2],
    [0.3, 0.3, 0.5, 0.8],
    [-0.32, 0.3, 0.42, -0.7],
  ])
    s.k.add(new THREE.ConeGeometry(0.045, 0.2, 5), GRASS, { at: [x, y, z], rot: [a, a, a * 2], ink: false });
  s.pole(0.03, [0.2, 0.7, 0.95], [0.2, 1.02, 0.95], DARK).helm(0.98, 0.46);
  return 0.58;
}

/** A bellhop's cart: a carpeted deck, a brass birdcage over it, and somebody else's luggage. */
function trolley(s: Shop, ride: number): null {
  s.box(0.78, 0.08, 1.9, ride, [0, 0.2, 0.55], [0, 0, 0], 0.03).box(0.7, 0.03, 0.5, 0x9c2f36, [0, 0.25, -0.1]);
  for (const x of [-0.3, 0.3]) for (const z of [-0.26, 1.34]) s.wheel(x, z, 0.09, 0.07, BRASS);
  // the cage: two hoops, meeting over the cases
  for (const x of [-0.34, 0.34]) {
    s.pole(0.026, [x, 0.22, 0.5], [x, 1.5, 0.5], BRASS).pole(0.026, [x, 0.22, 1.4], [x, 1.5, 1.4], BRASS);
    s.pole(0.026, [x, 1.5, 0.5], [x * 0.55, 1.76, 0.95], BRASS).pole(
      0.026,
      [x, 1.5, 1.4],
      [x * 0.55, 1.76, 0.95],
      BRASS,
    );
  }
  s.pole(0.026, [-0.2, 1.76, 0.95], [0.2, 1.76, 0.95], BRASS);
  for (const x of [-0.34, 0.34]) for (const z of [0.5, 1.4]) s.k.add(ball(0.045, 8), BRASS, { at: [x, 1.52, z] });
  // the bar the dummy pushes on
  s.pole(0.032, [-0.34, 1.18, 0.5], [0.34, 1.18, 0.5], BRASS);
  s.case(0.6, 0.36, 0.72, 0x3a6ea8, [0, 0.44, 0.96])
    .case(0.5, 0.26, 0.6, 0xc0503a, [0.03, 0.76, 0.94], 0.12)
    .case(0.38, 0.2, 0.44, 0x4d9a68, [-0.04, 1.0, 0.96], -0.2);
  s.k.add(ball(0.09, 10), 0xe8a0b8, { at: [0.12, 1.18, 0.98] }).add(ball(0.05, 8), 0xe8a0b8, { at: [0.12, 1.29, 1.0] });
  return null;
}

/** A hospital bed on castors: the back cranked up, rails, a blanket, a chart at the foot and a drip stand. */
function bed(s: Shop, ride: number): number {
  s.box(0.84, 0.08, 1.9, STEEL, [0, 0.36, 0.3], [0, 0, 0], 0.03)
    .box(0.78, 0.16, 1.2, SHEET, [0, 0.48, 0.55], [0, 0, 0], 0.06)
    .box(0.76, 0.16, 0.78, SHEET, [0, 0.76, -0.42], [-1.05, 0, 0], 0.06)
    .box(0.5, 0.12, 0.3, 0xdfe8f4, [0, 1.0, -0.5], [-1.05, 0, 0], 0.05)
    .box(0.82, 0.07, 0.62, ride, [0, 0.58, 0.82], [0, 0, 0], 0.03)
    .dot(0.83, 0.075, 0.1, SHEET, [0, 0.582, 0.52]);
  // the foot and head boards
  s.box(0.88, 0.5, 0.06, ride, [0, 0.6, 1.26], [0, 0, 0], 0.03).box(
    0.88,
    0.72,
    0.06,
    ride,
    [0, 0.7, -0.72],
    [0, 0, 0],
    0.03,
  );
  s.box(0.3, 0.34, 0.03, 0x8a6a44, [0.14, 0.64, 1.31], [0, 0, 0], 0.01).dot(
    0.24,
    0.26,
    0.02,
    SHEET,
    [0.14, 0.62, 1.33],
  );
  s.dot(0.16, 0.02, 0.01, TARGET, [0.14, 0.68, 1.345]).dot(0.12, 0.02, 0.01, STEEL, [0.12, 0.6, 1.345]);
  for (const x of [-0.42, 0.42]) {
    for (const y of [0.6, 0.72]) s.pole(0.016, [x, y, 0.06], [x, y, 0.8]);
    for (const z of [0.06, 0.43, 0.8]) s.pole(0.016, [x, 0.4, z], [x, 0.72, z]);
    for (const z of [-0.6, 1.16])
      s.pole(0.025, [x * 0.9, 0.36, z], [x * 0.9, 0.12, z]).wheel(x * 0.9, z, 0.1, 0.07, STEEL);
  }
  // the drip: a stand, its hook, a bag and the line down
  s.pole(0.018, [0.4, 0.4, -0.66], [0.4, 1.95, -0.66]).pole(0.016, [0.24, 1.95, -0.66], [0.56, 1.95, -0.66]);
  s.box(0.2, 0.3, 0.08, 0x9fe0e8, [0.54, 1.74, -0.66], [0, 0, 0], 0.035).dot(
    0.12,
    0.1,
    0.09,
    TARGET,
    [0.54, 1.76, -0.66],
  );
  s.pole(0.01, [0.54, 1.6, -0.66], [0.38, 0.95, -0.3], 0xe8f4f4);
  return 0.6;
}

/** A dodgem: a round tub in a fat rubber ring, a helm, and the pole up to a ceiling that is not there. */
function dodgem(s: Shop, ride: number): number {
  s.k
    .add(new THREE.TorusGeometry(0.52, 0.13, 8, 24).rotateX(Math.PI / 2), DARK, {
      at: [0, 0.27, 0.14],
      scale: [0.98, 1, 1.45],
    })
    .add(new THREE.TorusGeometry(0.52, 0.05, 6, 24).rotateX(Math.PI / 2), SHEET, {
      at: [0, 0.27, 0.14],
      scale: [1.2, 0.7, 1.62],
      ink: false,
    })
    .add(ball(0.5, 16), ride, { at: [0, 0.42, 0.42], scale: [0.96, 0.62, 1.14] })
    .add(ball(0.5, 16), ride, { at: [0, 0.44, -0.22], scale: [0.98, 0.56, 0.92] });
  s.box(0.56, 0.12, 0.46, DARK, [0, 0.62, -0.06], [0, 0, 0], 0.05)
    .box(0.6, 0.46, 0.12, DARK, [0, 0.86, -0.4], [-0.16, 0, 0], 0.06)
    .box(0.64, 0.12, 0.16, ride, [0, 1.1, -0.44], [-0.16, 0, 0], 0.05);
  // the racing stripe, the lamp and its chrome
  s.dot(0.16, 0.04, 0.5, SHEET, [0, 0.68, 0.66], [0.42, 0, 0]);
  s.k
    .add(ball(0.11, 12), LAMP, { at: [0, 0.54, 0.95] })
    .add(new THREE.TorusGeometry(0.12, 0.025, 6, 14), STEEL, { at: [0, 0.54, 0.96] });
  s.pole(0.022, [0, 0.6, -0.62], [0, 2.1, -0.78]);
  s.box(0.16, 0.03, 0.3, STEEL, [0, 2.12, -0.8], [0.25, 0, 0], 0.01);
  s.k.add(new THREE.SphereGeometry(0.09, 4, 2), 0x8fe6ff, { at: [0, 2.22, -0.82], ink: false });
  for (const x of [-0.3, 0.3]) for (const z of [-0.3, 0.6]) s.wheel(x, z, 0.09, 0.08);
  s.helm(1.0, 0.44);
  return 0.64;
}

/** A blown-up duck, strapped to a skateboard deck: one big ring, a neck, a beak and no doubts. */
function duck(s: Shop, ride: number): number {
  s.box(0.4, 0.06, 1.3, ride, [0, 0.2, 0.05], [0, 0, 0], 0.03);
  for (const z of [-0.42, 0.52]) for (const x of [-0.2, 0.2]) s.wheel(x, z, 0.09, 0.08);
  s.k
    .add(new THREE.TorusGeometry(0.4, 0.2, 10, 22).rotateX(Math.PI / 2), YELLOW, {
      at: [0, 0.46, 0],
      scale: [1.06, 1.1, 1.24],
    })
    .add(new THREE.CylinderGeometry(0.17, 0.24, 0.46, 14), YELLOW, { at: [0, 0.8, 0.66], rot: [0.12, 0, 0] })
    .add(ball(0.27, 16), YELLOW, { at: [0, 1.14, 0.72] })
    .add(new THREE.ConeGeometry(0.14, 0.32, 10), YELLOW, {
      at: [0, 0.68, -0.68],
      rot: [-0.7, 0, 0],
      scale: [1.2, 1, 0.7],
    })
    .add(rbox(0.26, 0.07, 0.24, 0.03), BEAK, { at: [0, 1.11, 1.03], rot: [-0.12, 0, 0] })
    .add(rbox(0.2, 0.05, 0.18, 0.02), BEAK, { at: [0, 1.04, 0.99], rot: [0.16, 0, 0] });
  for (const x of [-1, 1]) {
    s.k
      .add(ball(0.055, 10), DARK, { at: [x * 0.13, 1.22, 0.94], ink: false })
      .add(ball(0.018, 6), 0xffffff, { at: [x * 0.12, 1.245, 0.99], ink: false })
      // the wings, and the straps in the player's own colour
      .add(ball(0.2, 10), 0xffe070, { at: [x * 0.6, 0.56, -0.06], scale: [0.4, 0.75, 1.3], rot: [0.25, 0, 0] });
    s.box(0.1, 0.44, 0.09, ride, [x * 0.44, 0.44, 0.34], [0, 0, x * 0.3], 0.03);
  }
  // the valve, and a seat ring to sit in
  s.k.add(new THREE.CylinderGeometry(0.03, 0.04, 0.08, 8), SHEET, { at: [0.2, 0.68, -0.4], rot: [-0.3, 0, -0.2] });
  s.box(0.5, 0.1, 0.5, 0xffe070, [0, 0.44, 0], [0, 0, 0], 0.05);
  return 0.56;
}

/** The laboratory's own sled: a striped plate on runners, a bolted-down racing seat, and the ram that fires it. */
function sled(s: Shop, ride: number): number {
  s.box(0.84, 0.1, 1.9, STEEL, [0, 0.27, 0.1], [0, 0, 0], 0.03).box(
    0.7,
    0.04,
    1.0,
    ride,
    [0, 0.34, 0.24],
    [0, 0, 0],
    0.015,
  );
  for (const x of [-0.36, 0.36]) {
    s.box(0.1, 0.12, 2.1, DARK, [x, 0.14, 0.1], [0, 0, 0], 0.04);
    s.k.add(new THREE.TorusGeometry(0.16, 0.05, 6, 10, Math.PI / 2).rotateY(-Math.PI / 2), DARK, {
      at: [x, 0.29, 1.12],
      rot: [Math.PI / 2, 0, 0],
    });
  }
  // the nose: a crash plate in warning stripes
  s.box(0.92, 0.34, 0.1, YELLOW, [0, 0.42, 1.08], [0, 0, 0], 0.03);
  for (const x of [-0.32, -0.08, 0.16, 0.4]) s.dot(0.1, 0.33, 0.112, DARK, [x - 0.04, 0.42, 1.08], [0, 0, 0.5]);
  // the seat and its harness
  s.box(0.54, 0.14, 0.5, DARK, [0, 0.46, -0.04], [0, 0, 0], 0.05).box(
    0.5,
    0.8,
    0.14,
    DARK,
    [0, 0.84, -0.36],
    [-0.14, 0, 0],
    0.06,
  );
  for (const x of [-0.29, 0.29]) s.box(0.1, 0.34, 0.36, ride, [x, 0.7, -0.26], [0, 0, 0], 0.04);
  s.box(0.34, 0.2, 0.13, ride, [0, 1.28, -0.43], [-0.14, 0, 0], 0.05);
  // the ram: a cylinder each side, and the four burners at the back
  for (const x of [-0.24, 0.24]) {
    s.k
      .add(new THREE.CylinderGeometry(0.13, 0.13, 0.62, 12).rotateX(Math.PI / 2), 0xe8ecf0, { at: [x, 0.46, -0.8] })
      .add(new THREE.CylinderGeometry(0.132, 0.132, 0.1, 12).rotateX(Math.PI / 2), TARGET, {
        at: [x, 0.46, -0.68],
        ink: false,
      })
      .add(new THREE.CylinderGeometry(0.1, 0.15, 0.16, 12).rotateX(Math.PI / 2), DARK, { at: [x, 0.46, -1.16] })
      .add(new THREE.ConeGeometry(0.1, 0.5, 10).rotateX(-Math.PI / 2), BEAK, { at: [x, 0.46, -1.46], ink: false })
      .add(new THREE.ConeGeometry(0.05, 0.28, 8).rotateX(-Math.PI / 2), 0xfff0a0, { at: [x, 0.46, -1.34], ink: false });
  }
  // the quartered marks the cameras follow, and the bar to hold on to
  for (const x of [-1, 1]) s.k.decal(0.09, TARGET, { at: [x * 0.43, 0.29, 0.5], rot: [0, (x * Math.PI) / 2, 0] });
  for (const x of [-0.25, 0.25]) s.pole(0.025, [x, 0.32, 0.72], [x, 0.98, 0.5], STEEL);
  s.pole(0.03, [-0.27, 0.98, 0.5], [0.27, 0.98, 0.5], STEEL);
  return 0.54;
}

const MADE = [mower, trolley, bed, dodgem, duck, sled];

/** Ride `i` of the new ones (0 the mower), in `ride` colour where it has paint. */
export function buildNew(i: number, ride: number): Built {
  const s = new Shop();
  const seat = MADE[i](s, ride);
  return { kit: s.k, seat, flat: i === 2 };
}

/** Their effects in one race. */
export const rideFx = (w: World, fx: Fx): RideFx => new RideFx(w, fx);
