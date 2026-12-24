// Landmarks by the road (S07, 3.3.102-103): what tells one zone from another before its colours do. The meadow
// has farms, windmills and hay; the desert mesas, saguaros and pumpjacks; the autumn woods covered bridges,
// log cabins and leaf piles; the snow ski-lift towers, chalets and snowmen; the dusk coast lighthouses, neon
// signs and palms. Every zone also has the crash-test props (PROPS): test walls, target boards, grandstands
// of dummies and dummies by the road. Laid out in two steps:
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
// Track's own draws (trees, signs) are not shifted by them. The layout is the same on every quality tier: the
// cheap tiers leave out some of the small ones (shown) but the trees keep out of all of them, so a race has
// the same trees on every tier.

import * as THREE from 'three';
import { ROAD_HALF } from '../sim/config';
import { CUT } from '../sim/roadConfig';
import { Prng } from '../sim/rng';
import type { Road } from '../sim/road';
import { Chunks } from './chunks';
import type { CoreMark, Env, Mark, PackMark } from './env';
import { glowGeo, glowMaterial, markGeo } from './landmarkModels';
import { type Moving, Movers } from './movers';
import { toWorld, yawAt } from './road';
import { kitMaterial } from './toon';
import { groundAt } from './track';
import type { ZonePack } from './zones/pack';

/** How each kind is laid out: metres of road per one, how far out (|x|), the ground it takes (radius), its size. */
export interface Rule {
  every: number;
  x: [number, number];
  r: number;
  /** Stood upright on the lowest ground under it (true), or laid on the ground like the road's props. */
  upright: boolean;
  /** Scale range. */
  s: [number, number];
  /** Turned to show its front to the camera (+pi), square to the road ('road': its front to it), or any way at all. */
  facing: 'front' | 'side' | 'any' | 'road';
  /** G18a: on the pack's own side of the road only (the harbour's water, or its land: ZonePack.side). */
  side?: 1 | -1;
  /** Cut on the cheapest tiers (small things in numbers). */
  small?: boolean;
  /** A tree may stand next to it (it is a plant itself): not in `keepOut`. */
  grove?: boolean;
}

export const RULES: Record<CoreMark, Rule> & Partial<Record<PackMark, Rule>> = {
  farm: { every: 360, x: [46, 64], r: 13, upright: true, s: [0.95, 1.1], facing: 'front' },
  windmill: { every: 460, x: [40, 58], r: 8, upright: true, s: [0.9, 1.1], facing: 'front' },
  hay: { every: 55, x: [17, 40], r: 3, upright: false, s: [0.85, 1.15], facing: 'any', small: true },
  mesa: { every: 230, x: [88, 125], r: 0, upright: true, s: [16, 26], facing: 'any' },
  cactus: { every: 18, x: [15, 46], r: 1.5, upright: true, s: [0.8, 1.35], facing: 'any', small: true, grove: true },
  pumpjack: { every: 420, x: [34, 50], r: 5, upright: true, s: [1, 1.15], facing: 'side' },
  bridge: { every: 520, x: [44, 60], r: 11.5, upright: true, s: [0.95, 1.1], facing: 'front' },
  cabin: { every: 380, x: [38, 54], r: 7, upright: true, s: [0.9, 1.1], facing: 'front' },
  leaves: { every: 40, x: [15, 36], r: 1.6, upright: false, s: [0.8, 1.3], facing: 'any', small: true },
  lift: { every: 300, x: [40, 56], r: 7.5, upright: true, s: [0.95, 1.1], facing: 'front' },
  chalet: { every: 420, x: [44, 62], r: 9, upright: true, s: [0.95, 1.1], facing: 'front' },
  snowman: { every: 60, x: [15, 34], r: 1, upright: true, s: [0.85, 1.2], facing: 'front', small: true },
  lighthouse: { every: 800, x: [62, 90], r: 7.2, upright: true, s: [1, 1.15], facing: 'any' },
  neon: { every: 520, x: [34, 44], r: 3.5, upright: true, s: [1, 1.1], facing: 'front' },
  palm: { every: 26, x: [15, 44], r: 1.2, upright: true, s: [0.8, 1.3], facing: 'any', small: true, grove: true },
  wall: { every: 820, x: [36, 44], r: 5, upright: true, s: [1, 1.1], facing: 'front' },
  target: { every: 660, x: [34, 42], r: 3.5, upright: true, s: [1, 1.15], facing: 'front' },
  stand: { every: 900, x: [38, 48], r: 7, upright: true, s: [1, 1.05], facing: 'front' },
  crowd: { every: 430, x: [16, 24], r: 2.5, upright: true, s: [0.95, 1.1], facing: 'front', small: true },
};

/** The crash-test props every zone has, laid out after its own landmarks (so theirs are as they were). */
export const PROPS: readonly Mark[] = ['wall', 'target', 'stand', 'crowd'];

/** One landmark in sim coordinates. `r`: the ground it takes; `s`: its scale (a mesa's radius). */
export interface Spot {
  kind: Mark;
  x: number;
  z: number;
  r: number;
  s: number;
  h: number;
  yaw: number;
  /** The tier share below which a small one is left out (0 for the rest: always shown). */
  cut: number;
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

/** The share of the small landmarks a quality tier shows. */
export const thinAt = (tier: number) => Math.min(1, 0.5 + tier * 0.1);

/**
 * Where everything in `env.marks` and PROPS stands along a course, deterministic in `seed`, the same on
 * every tier (see `shown`).
 */
export function plan(env: Env, seed: number, length: number, R: Road, pack?: ZonePack): Spot[] {
  const rnd = new Prng(seed * 53 + 11);
  const out: Spot[] = [];
  const end = length + PAST;
  for (const kind of [...env.marks, ...PROPS]) {
    const rule = RULES[kind];
    if (!rule) continue; // a road whose pack isn't here
    // big ones start past FIRST, alternating sides, a jittered gap apart; small ones are scattered, and start
    // at once unless they are rarer than FIRST (the dummies by the road: none in the opening frame)
    let z = rule.small && rule.every < FIRST ? 30 : FIRST + rnd.float() * rule.every * 0.5;
    let side = rnd.float() < 0.5 ? -1 : 1;
    const own = rule.side && pack?.side ? rule.side * pack.side(seed) : 0;
    // the n-th small one of a kind is left out below the golden-ratio fraction of n: evenly, with no draw
    let n = 0;
    while (z < end) {
      const s = rule.s[0] + rnd.float() * (rule.s[1] - rule.s[0]);
      const r = kind === 'mesa' ? s : rule.r * s;
      if (own) side = own;
      const x = side * (rule.x[0] + rnd.float() * (rule.x[1] - rule.x[0]));
      const h = kind === 'mesa' ? s * (0.55 + rnd.float() * 0.35) : s;
      const yaw =
        rule.facing === 'any'
          ? rnd.float() * Math.PI * 2
          : rule.facing === 'road'
            ? (side * Math.PI) / 2
            : (rnd.float() - 0.5) * 0.5 + (rule.facing === 'front' ? Math.PI : 0);
      const ok =
        Math.abs(x) - r >= (rule.small ? ROAD_HALF + 6 : 30) &&
        !nearTrail(R, length, x, z, r) &&
        !(!own && pack?.off?.(x, r, seed)) &&
        !out.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r + 2) ** 2);
      const cut = rule.small ? (++n * 0.6180339887) % 1 : 0;
      if (ok) out.push({ kind, x, z, r, s, h, yaw, cut });
      z += rule.every * (0.6 + rnd.float() * 0.8);
      side = rule.small ? (rnd.float() < 0.5 ? -1 : 1) : -side;
    }
  }
  return out;
}

/** The spots a quality tier shows: all but some of the small ones on the cheap tiers. */
export function shown(spots: readonly Spot[], tier: number): Spot[] {
  const thin = thinAt(tier);
  return spots.filter((s) => s.cut < thin);
}

/**
 * The ground the landmarks take (for the Track's trees): every spot but the plants a tree may stand by
 * (cactus, palm). Given every spot, not a tier's share, so the trees are the same on every tier.
 */
export function keepOut(spots: readonly Spot[]): (x: number, z: number) => boolean {
  const big = spots.filter((s) => !RULES[s.kind]?.grove);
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
  const rule = RULES[s.kind] as Rule;
  if (rule.upright) {
    toWorld(s.x, 0, s.z, o.position);
    o.position.y = footing(s) - (SINK[s.kind] ?? 0.12);
    o.rotation.set(0, (rule.facing === 'any' ? 0 : yawAt(s.z)) + s.yaw, 0);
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

/** G18a: what a road's pack puts along it besides, where its trees may not grow, and whether its lamps are lit. */
export interface Beside {
  dark: boolean;
  dress(C: Chunks): void;
  bare(x: number): boolean;
}

/**
 * The landmarks of one race, built against the course the last Track put in use. Instanced per kind and per
 * course slice (chunks.ts), on the one kit material; the models are kept across races (landmarkModels.ts), so
 * the race view's dispose frees only the instanced meshes.
 */
export class Landmarks {
  readonly group: THREE.Group;
  readonly keepOut: (x: number, z: number) => boolean;
  /** What this tier builds. */
  readonly spots: Spot[];
  /** The moving parts (T09 3.3.128: sails, beams, chairs, arms), once built. */
  movers: Movers | null = null;
  private readonly C = new Chunks();

  /** `all`: the whole layout (plan); `tier`: the quality tier, which decides how many small ones are built. */
  constructor(
    all: Spot[],
    tier: number,
    private readonly pack?: Beside,
  ) {
    this.group = this.C.group;
    this.group.name = 'landmarks';
    const taken = keepOut(all);
    this.keepOut = pack ? (x, z) => pack.bare(x) || taken(x, z) : taken;
    this.spots = shown(all, tier);
  }

  /** Call after the Track: it is what puts the course's bend in use. */
  build(): THREE.Group {
    const o = new THREE.Object3D();
    const kinds = new Set(this.spots.map((s) => s.kind));
    const moving: Moving[] = [];
    for (const kind of kinds) {
      const spots = this.spots.filter((s) => s.kind === kind);
      const items = spots.map((s) => ({ z: s.z, m: matrixOf(s, o) }));
      this.C.sliced(markGeo(kind), kitMaterial(), items);
      // the lit parts (a lighthouse's lamp, a sign's neon) draw unlit, in a second mesh where there are any
      const glow = this.pack?.dark === false ? null : glowGeo(kind);
      if (glow) this.C.sliced(glow, glowMaterial(), items);
      spots.forEach((s, i) => moving.push({ kind, m: items[i].m, x: s.x, z: s.z }));
    }
    this.pack?.dress(this.C);
    this.C.seal();
    this.movers = new Movers(moving);
    if (this.movers.meshes.length) this.group.add(...this.movers.meshes);
    return this.group;
  }

  /** Each frame, before drawing: the moving parts, `dt` on, posed for what `cam` sees. */
  animate(dt: number, cam: THREE.Camera): void {
    this.movers?.animate(dt, cam);
  }
}
