// Landmarks by the road (S07, 3.3.102): what tells one zone from another before its colours do. The meadow
// has farms, windmills and hay; the desert mesas, saguaros and pumpjacks. Laid out in two steps:
//
//   plan  - before the Track is built, in sim coordinates: where each one stands, and the ground it takes, so
//           the Track grows no tree inside a barn (Track's `keepOut`).
//   build - after it, once the course's bend is in use (road.ts): each item is stood on the drawn ground.
//
// The big ones stand upright, as a building does on a hillside: at the lowest point of the drawn ground under
// them (track.ts groundAt, which follows the mesh, bank and all), so no corner floats; the uphill side goes
// into the ground. They turn with the road (yawAt) to show their fronts to the camera coming up it. The hay
// lies on the ground: tilted to the drawn ground's slope under it (not the road's bank, which fades the other
// way beside the road) and let down to its lowest point there. Everything keeps off the road, its barriers and the
// trails, and the big ones stand 30 m clear of the road's centre at least.
//
// Seeded from the race's seed with a Prng of its own, so the same race lays out the same landmarks and the
// Track's own draws (trees, signs) are not shifted by them.

import * as THREE from 'three';
import { CUT, ROAD_HALF } from '../sim/config';
import { Prng } from '../sim/rng';
import type { Road } from '../sim/road';
import { Chunks } from './chunks';
import type { Env, Mark } from './env';
import { markGeo } from './landmarkModels';
import { toWorld, yawAt } from './road';
import { kitMaterial } from './toon';
import { groundAt } from './track';

/** How each kind is laid out: metres of road per one, how far out (|x|), the ground it takes (radius), its size. */
interface Rule {
  every: number;
  x: [number, number];
  r: number;
  /** Stood upright on the lowest ground under it (true), or laid on the ground like the road's props. */
  upright: boolean;
  /** Scale range. */
  s: [number, number];
  /** Turned to show its front to the camera (+pi), or any way at all. */
  facing: 'front' | 'side' | 'any';
  /** Cut on the cheapest tiers (small things in numbers). */
  small?: boolean;
}

export const RULES: Record<Mark, Rule> = {
  farm: { every: 360, x: [46, 64], r: 13, upright: true, s: [0.95, 1.1], facing: 'front' },
  windmill: { every: 460, x: [40, 58], r: 8, upright: true, s: [0.9, 1.1], facing: 'front' },
  hay: { every: 55, x: [17, 40], r: 3, upright: false, s: [0.85, 1.15], facing: 'any', small: true },
  mesa: { every: 230, x: [88, 125], r: 0, upright: true, s: [16, 26], facing: 'any' },
  cactus: { every: 18, x: [15, 46], r: 1.5, upright: true, s: [0.8, 1.35], facing: 'any', small: true },
  pumpjack: { every: 420, x: [34, 50], r: 5, upright: true, s: [1, 1.15], facing: 'side' },
};

/** One landmark in sim coordinates. `r`: the ground it takes; `s`: its scale (a mesa's radius). */
export interface Spot {
  kind: Mark;
  x: number;
  z: number;
  r: number;
  s: number;
  h: number;
  yaw: number;
}

/** The first big landmark is this far down the road, so the opening frame is the race, not the scenery. */
const FIRST = 110;
/** Laid out up to this far past the finish (the Track's dressing runs to length + 320). */
const PAST = 300;
/** Keep this far off a trail's outside edge. */
const TRAIL_PAD = 4;

/** Is (x, z), give or take `r`, on or by a trail, or the gates' posts? */
export function nearTrail(R: Road, length: number, x: number, z: number, r: number): boolean {
  for (const c of R.cuts)
    if (x * c.side > 0 && Math.abs(x) - r < CUT.outer + TRAIL_PAD && z > c.z0 - 12 - r && z < c.z1 + 12 + r)
      return true;
  // the start and finish arches' posts stand just off the road
  if (Math.abs(x) - r < ROAD_HALF + 8 && (Math.abs(z - 12) < 6 + r || Math.abs(z - length) < 6 + r)) return true;
  return false;
}

/** Where everything in `env.marks` stands along a course, deterministic in `seed`. `tier`: the quality tier. */
export function plan(env: Env, seed: number, length: number, R: Road, tier: number): Spot[] {
  const rnd = new Prng(seed * 53 + 11);
  const out: Spot[] = [];
  const end = length + PAST;
  const thin = Math.min(1, 0.5 + tier * 0.1);
  for (const kind of env.marks) {
    const rule = RULES[kind];
    // big ones start past FIRST, alternating sides, a jittered gap apart; small ones are scattered
    let z = rule.small ? 30 : FIRST + rnd.float() * rule.every * 0.5;
    let side = rnd.float() < 0.5 ? -1 : 1;
    const step = rule.small ? rule.every / thin : rule.every;
    while (z < end) {
      const s = rule.s[0] + rnd.float() * (rule.s[1] - rule.s[0]);
      const r = kind === 'mesa' ? s : rule.r * s;
      const x = side * (rule.x[0] + rnd.float() * (rule.x[1] - rule.x[0]));
      const h = kind === 'mesa' ? s * (0.55 + rnd.float() * 0.35) : s;
      const yaw =
        rule.facing === 'any'
          ? rnd.float() * Math.PI * 2
          : (rnd.float() - 0.5) * 0.5 + (rule.facing === 'front' ? Math.PI : 0);
      const ok =
        Math.abs(x) - r >= (rule.small ? ROAD_HALF + 6 : 30) &&
        !nearTrail(R, length, x, z, r) &&
        !out.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r + 2) ** 2);
      if (ok) out.push({ kind, x, z, r, s, h, yaw });
      z += step * (0.6 + rnd.float() * 0.8);
      side = rule.small ? (rnd.float() < 0.5 ? -1 : 1) : -side;
    }
  }
  return out;
}

/** The ground the landmarks take (for the Track's trees): every spot but a cactus, which a tree may stand by. */
export function keepOut(spots: readonly Spot[]): (x: number, z: number) => boolean {
  const big = spots.filter((s) => s.kind !== 'cactus');
  return (x, z) => big.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + 2.5) ** 2);
}

/** The lowest drawn ground under a spot: over its footprint's corners, edges and middle. */
export function footing(s: Spot): number {
  let y = Infinity;
  const r = Math.max(s.r, 0.5);
  for (const dx of [-r, 0, r]) for (const dz of [-r, 0, r]) y = Math.min(y, groundAt(s.x + dx, s.z + dz));
  return y;
}

/** Steps across a footprint, as shares of its radius: a kink in the ground between two of them can't float it. */
const ACROSS = [-1, -0.5, 0, 0.5, 1];

/**
 * The drawn ground's tilt under a spot, as slopes along sim x and z, and how far its lowest point over the
 * footprint is under the plane of that tilt through the middle (0 or less).
 */
export function lie(s: Spot): { gx: number; gz: number; low: number } {
  const r = Math.max(s.r, 0.5);
  const gx = (groundAt(s.x + r, s.z) - groundAt(s.x - r, s.z)) / (2 * r);
  const gz = (groundAt(s.x, s.z + r) - groundAt(s.x, s.z - r)) / (2 * r);
  const y0 = groundAt(s.x, s.z);
  let low = 0;
  for (const u of ACROSS)
    for (const v of ACROSS) low = Math.min(low, groundAt(s.x + u * r, s.z + v * r) - (y0 + gx * u * r + gz * v * r));
  return { gx, gz, low };
}

const spin = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/** How far each upright kind is sunk under the lowest ground (a mesa's model reaches below 0 on its own). */
const SINK: Partial<Record<Mark, number>> = { cactus: 0.15 };

/** One spot's model matrix, stood on the course as it is bent now. */
export function matrixOf(s: Spot, o: THREE.Object3D): THREE.Matrix4 {
  if (RULES[s.kind].upright) {
    toWorld(s.x, 0, s.z, o.position);
    o.position.y = footing(s) - (SINK[s.kind] ?? 0.12);
    o.rotation.set(0, (RULES[s.kind].facing === 'any' ? 0 : yawAt(s.z)) + s.yaw, 0);
  } else {
    // tilted to the ground (as place() tilts a car to the road: sim +x is world -x, so a rise toward sim -x is
    // a positive roll), let down to the lowest of it, then turned its own way about its tilted up
    const { gx, gz, low } = lie(s);
    toWorld(s.x, 0, s.z, o.position);
    o.position.y = groundAt(s.x, s.z) + low - 0.1;
    o.rotation.set(-Math.atan(gz), yawAt(s.z), Math.atan(-gx), 'YXZ');
    o.quaternion.multiply(spin.setFromAxisAngle(UP, s.yaw));
  }
  if (s.kind === 'mesa') o.scale.set(s.s, s.h, s.s);
  else o.scale.setScalar(s.s);
  o.updateMatrix();
  return o.matrix.clone();
}

/**
 * The landmarks of one race, built against the course the last Track put in use. Instanced per kind and per
 * course slice (chunks.ts), on the one kit material; the models are kept across races (landmarkModels.ts), so
 * the race view's dispose frees only the instanced meshes.
 */
export class Landmarks {
  readonly group: THREE.Group;
  readonly keepOut: (x: number, z: number) => boolean;
  private readonly C = new Chunks();

  constructor(readonly spots: Spot[]) {
    this.group = this.C.group;
    this.group.name = 'landmarks';
    this.keepOut = keepOut(spots);
  }

  /** Call after the Track: it is what puts the course's bend in use. */
  build(): THREE.Group {
    const o = new THREE.Object3D();
    const kinds = new Set(this.spots.map((s) => s.kind));
    for (const kind of kinds) {
      const items = this.spots.filter((s) => s.kind === kind).map((s) => ({ z: s.z, m: matrixOf(s, o) }));
      this.C.sliced(markGeo(kind), kitMaterial(), items);
    }
    this.C.seal();
    return this.group;
  }
}
