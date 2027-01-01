// Traffic (instanced, five car shapes), the security buggy, weapon pickups and blob shadows.

import * as THREE from 'three';
import type { World } from '../sim/world';
import { place } from './road';
import { CarLights } from './carLights';
import { makeWeapon, stale } from './rider';
import { ACCESS } from './access';
import type { WeaponKind } from '../sim/config';
import { Kit, cached, kitMaterial, paintedMaterial, prim, roundedBox, shared } from './toon';

const MAX_CARS = 48;
const o = new THREE.Object3D();
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Car parts. Front is +z; the camera mostly sees the back, so that is where the detail goes.
const GLASS = 0x7fa8c8;
const DARK = 0x26262c;
const TAIL = 0xff4a36;
const HEAD = 0xfff2c0;
const HUB = 0xb4bac2;
export const PAINT = { paint: 1 } as const;
export const CAR_INK = 0.045;
/** A chamfered box: rounded corners with one segment, cheap enough for a street full of cars. */
export const cbox = (w: number, h: number, d: number, r = 0.08) =>
  prim(`cb:${w},${h},${d},${r}`, () => roundedBox(w, h, d, r));
const tyre = (r: number, w: number) => new THREE.CylinderGeometry(r, r, w, 12).rotateZ(Math.PI / 2);
const hub = (r: number, w: number) => new THREE.CylinderGeometry(r, r, w, 8).rotateZ(Math.PI / 2);

/** Wheels, bumpers, lights and plate shared by every car type; `len` is the body length, `y` its middle. */
export function chassis(k: Kit, len: number, y = 0.72): Kit {
  const zr = -len / 2;
  const zf = len / 2;
  for (const z of [zr + 0.85, zf - 0.85]) {
    for (const x of [-0.8, 0.8])
      k.add(tyre(0.4, 0.34), DARK, { at: [x, 0.4, z] }).add(hub(0.19, 0.36), HUB, { at: [x, 0.4, z], ink: false });
  }
  k.add(cbox(1.78, 0.2, 0.2, 0.06), DARK, { at: [0, y - 0.28, zr - 0.02] })
    .add(cbox(1.78, 0.2, 0.2, 0.06), DARK, { at: [0, y - 0.28, zf + 0.02] })
    .add(cbox(0.42, 0.14, 0.04, 0.02), 0xf2f0e4, { at: [0, y - 0.04, zr - 0.01], ink: false });
  for (const x of [-0.62, 0.62]) {
    k.add(cbox(0.36, 0.17, 0.05, 0.03), TAIL, { at: [x, y + 0.12, zr - 0.01], ink: false }).add(
      cbox(0.32, 0.15, 0.05, 0.03),
      HEAD,
      { at: [x, y + 0.08, zf + 0.01], ink: false },
    );
  }
  return k;
}

/** Lower body, a glass cabin with painted pillars, and a painted roof slab. */
export function saloon(len: number, cabLen: number, cabZ: number, cabH = 0.54): Kit {
  const k = new Kit(CAR_INK)
    .add(cbox(1.72, 0.6, len, 0.14), 0xffffff, { at: [0, 0.72, 0], ...PAINT })
    .add(cbox(1.58, cabH, cabLen, 0.1), GLASS, { at: [0, 1.02 + cabH / 2, cabZ] })
    .add(cbox(1.66, 0.11, cabLen + 0.06, 0.05), 0xffffff, { at: [0, 1.04 + cabH, cabZ], ...PAINT });
  for (const x of [-0.8, 0.8])
    k.add(cbox(0.06, cabH, 0.14, 0.02), 0xffffff, { at: [x, 1.02 + cabH / 2, cabZ - 0.1], ink: false, ...PAINT });
  return chassis(k, len);
}

/** Five car shapes, all inside the sim's 1.9 x 4.4 m footprint. */
const CAR_KITS: (() => Kit)[] = [
  // hatchback
  () => saloon(3.8, 2.0, -0.45, 0.58),
  // three-box saloon
  () => saloon(4.4, 2.0, -0.15),
  // van
  () =>
    chassis(
      new Kit(CAR_INK)
        .add(cbox(1.76, 1.42, 3.5, 0.16), 0xffffff, { at: [0, 1.13, -0.42], ...PAINT })
        .add(cbox(1.72, 0.62, 0.95, 0.14), 0xffffff, { at: [0, 0.73, 1.68], ...PAINT })
        .add(cbox(1.6, 0.6, 0.5, 0.1), GLASS, { at: [0, 1.3, 1.25], rot: [-0.5, 0, 0] })
        .add(cbox(1.8, 0.36, 2.3, 0.06), GLASS, { at: [0, 1.5, -0.1], ink: false })
        .add(cbox(1.3, 0.4, 0.04, 0.03), GLASS, { at: [0, 1.48, -2.18], ink: false })
        .add(cbox(0.06, 1.2, 0.04, 0.02), DARK, { at: [0, 1.15, -2.2], ink: false }),
      4.3,
    ),
  // pickup with a crate in the bed
  () =>
    chassis(
      new Kit(CAR_INK)
        .add(cbox(1.72, 0.6, 4.4, 0.14), 0xffffff, { at: [0, 0.72, 0], ...PAINT })
        .add(cbox(1.58, 0.56, 1.25, 0.1), GLASS, { at: [0, 1.3, 0.55] })
        .add(cbox(1.66, 0.11, 1.32, 0.05), 0xffffff, { at: [0, 1.62, 0.55], ...PAINT })
        .add(cbox(1.5, 0.04, 2.1, 0.01), DARK, { at: [0, 1.03, -1.1], ink: false })
        .add(cbox(0.1, 0.34, 2.2, 0.04), 0xffffff, { at: [0.81, 1.18, -1.1], ...PAINT })
        .add(cbox(0.1, 0.34, 2.2, 0.04), 0xffffff, { at: [-0.81, 1.18, -1.1], ...PAINT })
        .add(cbox(1.72, 0.34, 0.1, 0.04), 0xffffff, { at: [0, 1.18, -2.15], ...PAINT })
        .add(cbox(0.8, 0.62, 0.8, 0.06), 0xc0904e, { at: [0.15, 1.34, -1.1], rot: [0, 0.3, 0] }),
      4.4,
    ),
  // SUV with a roof rack and a spare wheel
  () =>
    chassis(
      new Kit(CAR_INK)
        .add(cbox(1.76, 0.72, 4.3, 0.16), 0xffffff, { at: [0, 0.8, 0], ...PAINT })
        .add(cbox(1.62, 0.6, 2.8, 0.1), GLASS, { at: [0, 1.46, -0.3] })
        .add(cbox(1.7, 0.12, 2.9, 0.05), 0xffffff, { at: [0, 1.8, -0.3], ...PAINT })
        .add(cbox(0.08, 0.08, 2.4, 0.02), DARK, { at: [0.66, 1.92, -0.3] })
        .add(cbox(0.08, 0.08, 2.4, 0.02), DARK, { at: [-0.66, 1.92, -0.3] })
        .add(cbox(0.06, 0.6, 0.14, 0.02), 0xffffff, { at: [0.8, 1.46, -1.6], ink: false, ...PAINT })
        .add(cbox(0.06, 0.6, 0.14, 0.02), 0xffffff, { at: [-0.8, 1.46, -1.6], ink: false, ...PAINT })
        .add(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 12).rotateX(Math.PI / 2), DARK, { at: [0, 1.0, -2.3] })
        .add(new THREE.CylinderGeometry(0.18, 0.18, 0.28, 8).rotateX(Math.PI / 2), 0xffffff, {
          at: [0, 1.0, -2.3],
          ink: false,
          ...PAINT,
        }),
      4.3,
      0.8,
    ),
];

/** Car shape `i`'s merged geometry, built once and kept across races (merging the outlines is the slow part). */
export const carGeo = (i: number): THREE.BufferGeometry =>
  cached(`car${i}`, () => CAR_KITS[i % CAR_KITS.length]().build());
export const CAR_SHAPES = CAR_KITS.length;

/** A car's shape: fixed by its id, so it never changes mid-race, and the sim never hears of it. */
const carType = (id: number) => (Math.imul(id, 2654435761) >>> 0) % CAR_KITS.length;

/** Car shapes a road has of its own (G18a, zones/pack.ts), by the shape they stand in for: its `key` keeps them apart. */
export interface OwnCars {
  key: string;
  cars: Partial<Record<number, () => Kit>>;
}

export class Traffic {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[];
  private readonly n: number[];
  private readonly col = new THREE.Color();
  private readonly lights = new CarLights(MAX_CARS);

  constructor(own?: OwnCars) {
    this.meshes = CAR_KITS.map((_, i) => {
      const kit = own?.cars[i];
      const geo = kit ? cached(`car${i}:${own?.key}`, () => kit().build()) : carGeo(i);
      const mesh = new THREE.InstancedMesh(geo, paintedMaterial(), MAX_CARS);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.setColorAt(0, this.col.set(0xffffff));
      this.group.add(mesh);
      return mesh;
    });
    this.n = this.meshes.map(() => 0);
    this.group.add(this.lights.mesh);
  }

  update(w: World, alpha: number): void {
    this.n.fill(0);
    this.lights.begin();
    for (const c of w.cars) {
      const t = carType(c.id);
      const i = this.n[t];
      if (i >= MAX_CARS) continue;
      this.n[t]++;
      const z = lerp(c.pz, c.z, alpha);
      place(o, c.x, 0, z, c.speed < 0 ? Math.PI : 0);
      o.updateMatrix();
      this.meshes[t].setMatrixAt(i, o.matrix);
      this.meshes[t].setColorAt(i, this.col.set(c.color));
      this.lights.car(c, this.meshes[t].geometry, z, Math.abs(z - w.player.z), w.tick);
    }
    this.lights.end();
    for (let t = 0; t < this.meshes.length; t++) {
      const m = this.meshes[t];
      m.count = this.n[t];
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

/** The buggy's body, cage and wheels as one merged mesh. */
function patrolKit(): THREE.BufferGeometry {
  const k = new Kit(CAR_INK)
    .add(cbox(1.78, 0.72, 3.3, 0.16), 0xf2f2ee, { at: [0, 0.72, 0] })
    .add(cbox(1.82, 0.18, 3.0, 0.05), 0xf07a20, { at: [0, 0.78, 0], ink: false })
    .add(cbox(1.6, 0.06, 1.2, 0.02), DARK, { at: [0, 1.09, -0.5], ink: false })
    .add(cbox(1.56, 0.08, 0.08, 0.02), DARK, { at: [0, 2.05, -0.45] })
    .decal(0.2, 0xf4d23c, { at: [0, 0.82, -1.69], rot: [0, Math.PI, 0] });
  for (const x of [-0.72, 0.72]) {
    k.add(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), DARK, { at: [x, 1.55, -0.45] }).add(
      new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6),
      DARK,
      { at: [x, 1.45, 0.25], rot: [0.75, 0, 0] },
    );
    for (const z of [-1.05, 1.05])
      k.add(tyre(0.42, 0.36), DARK, { at: [x * 1.12, 0.42, z] }).add(hub(0.2, 0.38), HUB, {
        at: [x * 1.12, 0.42, z],
        ink: false,
      });
  }
  return k.build();
}
let lamp: THREE.BufferGeometry | null = null;

/** The test-site security buggy: white with an orange stripe, a roll cage and a flashing light bar. */
export class PatrolView {
  readonly root = new THREE.Group();
  private readonly red: THREE.MeshBasicMaterial;
  private readonly blue: THREE.MeshBasicMaterial;
  private t = 0;

  constructor() {
    this.root.add(new THREE.Mesh(cached('patrol', patrolKit), kitMaterial()));
    this.red = new THREE.MeshBasicMaterial({ color: 0xff2020 });
    this.blue = new THREE.MeshBasicMaterial({ color: 0x2a6fff });
    lamp ??= shared(cbox(0.6, 0.2, 0.3, 0.05));
    const l1 = new THREE.Mesh(lamp, this.red);
    l1.position.set(0.4, 2.18, -0.45);
    const l2 = new THREE.Mesh(lamp, this.blue);
    l2.position.set(-0.4, 2.18, -0.45);
    this.root.add(l1, l2);
    this.root.visible = false;
  }

  update(w: World, alpha: number, dt: number): void {
    const pt = w.patrol;
    this.root.visible = pt.active;
    if (!this.root.visible) return;
    this.t += dt * (pt.mode === 'block' || pt.mode === 'squeeze' || pt.mode === 'halt' ? 14 : 7);
    const on = Math.sin(this.t) > 0;
    this.red.color.setHex(on ? 0xff2020 : 0x501010);
    this.blue.color.setHex(on ? 0x102050 : 0x2a6fff);
    place(this.root, lerp(pt.px, pt.x, alpha), 0, lerp(pt.pz, pt.z, alpha));
  }
}

/**
 * The gold ring under every pickup: one geometry and material for all of them, kept across races. With the
 * colour-blind shapes on (S11) each weapon's ring has its own outline -- the pan's round, the bat's a
 * triangle, the oil's a square, and the 3.3.110 four have five, six, eight and twelve sides, G17's what is left -- on top of the
 * weapons' own shapes.
 */
const RING_SIDES: Record<WeaponKind, number> = {
  pan: 24,
  bat: 3,
  oil: 4,
  noodle: 5,
  chicken: 6,
  cone: 8,
  foam: 12,
  // G17
  plunger: 7,
  baguette: 9,
  hammer: 10,
  mop: 11,
  sign: 16,
};
const ringGeos = new Map<number, THREE.BufferGeometry>();
let ringGeo: THREE.BufferGeometry | null = null;
let ringMat: THREE.Material | null = null;

interface PickupView {
  root: THREE.Group;
  spin: THREE.Group;
  wpn: THREE.Group;
  seen: number;
}

/** The weapon as it hangs over the road, larger than in a hand. */
function onOffer(spin: THREE.Group, kind: WeaponKind): THREE.Group {
  const wpn = makeWeapon(kind);
  wpn.scale.setScalar(1.8);
  wpn.position.set(0, 0, -0.7);
  spin.add(wpn);
  return wpn;
}

export class Pickups {
  readonly group = new THREE.Group();
  /**
   * A ring that is never shown, so the shader warm-up (RaceView.prewarm) meets the ring's program before
   * the first pickup appears.
   */
  readonly proto: THREE.Mesh;
  private readonly views = new Map<number, PickupView>();
  private t = 0;
  /** Bumped every update; a view not stamped with it has no pickup any more. */
  private stamp = 0;
  private readonly sweep = (v: PickupView, id: number) => {
    if (v.seen !== this.stamp) {
      v.root.removeFromParent();
      this.views.delete(id);
    }
  };

  constructor() {
    this.proto = this.ring();
    this.proto.visible = false;
    this.group.add(this.proto);
  }

  private ring(kind?: WeaponKind): THREE.Mesh {
    ringGeo ??= shared(new THREE.TorusGeometry(0.9, 0.08, 6, 24));
    ringMat ??= shared(new THREE.MeshBasicMaterial({ color: 0xf2c230 }));
    let geo = ringGeo;
    const n = kind && ACCESS.cb ? RING_SIDES[kind] : 24;
    if (n !== 24) {
      geo = ringGeos.get(n) ?? shared(new THREE.TorusGeometry(0.95, 0.1, 6, n));
      ringGeos.set(n, geo);
    }
    const ring = new THREE.Mesh(geo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    return ring;
  }

  update(w: World, dt: number): void {
    this.t += dt;
    const stamp = ++this.stamp;
    for (const k of w.pickups) {
      let v = this.views.get(k.id);
      if (!v) {
        const spin = new THREE.Group();
        const wpn = onOffer(spin, k.kind);
        const root = new THREE.Group();
        root.add(spin, this.ring(k.kind));
        v = { root, spin, wpn, seen: stamp };
        this.views.set(k.id, v);
        this.group.add(root);
      }
      v.seen = stamp;
      if (stale(v.wpn, k.kind)) {
        v.wpn.removeFromParent();
        v.wpn = onOffer(v.spin, k.kind);
      }
      place(v.root, k.x, 0, k.z);
      v.spin.position.y = 1 + Math.sin(this.t * 3 + k.id) * 0.15;
      v.spin.rotation.y = this.t * 2.5;
    }
    // deleting the entry being visited is safe in Map.forEach
    this.views.forEach(this.sweep);
  }
}

let foeGeo: THREE.BufferGeometry | null = null;
let foeMat: THREE.Material | null = null;

/**
 * S11, colour-blind shapes: a rival's hat with a dark arrowhead over it pointing down at the head, so a foe
 * is told from the player by shape, not by the colours of the dummies. The player wears no mark.
 */
export function foeMark(hat: THREE.Object3D | null): THREE.Object3D {
  foeGeo ??= shared(new THREE.ConeGeometry(0.15, 0.32, 4).rotateX(Math.PI));
  foeMat ??= shared(new THREE.MeshBasicMaterial({ color: 0x16161a }));
  const g = new THREE.Group();
  const m = new THREE.Mesh(foeGeo, foeMat);
  m.position.y = 0.62;
  g.add(m);
  if (hat) g.add(hat);
  return g;
}

let disc: THREE.BufferGeometry | null = null;

/** Dark ellipses under riders, cars and the buggy, one instanced mesh. */
export class Shadows {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  /** Which way, on the ground, the light throws them (world x, z), how far (m) and how much longer along it. */
  private ux = 0;
  private uz = 0;
  private off = 0;
  private stretch = 0;

  constructor(max = 80) {
    disc ??= shared(new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2));
    const m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(disc, m, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /**
   * Aim them away from where the light shines from (T09, §3.3.125): still round spots, pushed a little off
   * what casts them and drawn out along the light, more the lower it is. Noon's high sun barely moves them;
   * a morning or dusk sun lays them out long; the moon's are fainter.
   */
  light(from: readonly [number, number, number], night: boolean): void {
    const [lx, ly, lz] = from;
    const h = Math.hypot(lx, lz);
    const low = h / Math.max(1, ly); // cot of the light's height
    this.ux = h > 0 ? -lx / h : 0;
    this.uz = h > 0 ? -lz / h : 0;
    this.off = Math.min(0.9, 0.35 * low);
    this.stretch = Math.min(0.8, 0.25 * low);
    (this.mesh.material as THREE.MeshBasicMaterial).opacity = night ? 0.2 : 0.28;
  }

  begin(): void {
    this.n = 0;
  }

  add(x: number, z: number, w: number, l: number): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    place(o, x, 0.03, z);
    o.position.x += this.ux * this.off;
    o.position.z += this.uz * this.off;
    o.scale.set(w, 1, l);
    o.updateMatrix();
    o.scale.set(1, 1, 1);
    if (this.stretch > 0) {
      // each axis of the spot drawn out along the light's line on the ground, about the spot's own centre
      const e = o.matrix.elements;
      for (const c of [0, 4, 8]) {
        const k = this.stretch * (e[c] * this.ux + e[c + 2] * this.uz);
        e[c] += k * this.ux;
        e[c + 2] += k * this.uz;
      }
    }
    this.mesh.setMatrixAt(this.n++, o.matrix);
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
