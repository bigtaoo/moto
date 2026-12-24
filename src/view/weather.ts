// Weather (S07, 3.3.103): what falls or flies round the camera in each zone. Desert dust blown low across the
// road, autumn leaves tumbling down, snow, and over the dusk coast a few gulls gliding high up, dark against
// the sunset. The meadow is the clear day the others are told from.
//
// One instanced mesh, like the hit sparks (fx.ts), with a fixed cap, unlit, in the fog. Nothing is kept per
// particle: each one is a fixed start and velocity (drawn once per zone), and where it is now is worked out
// from the scene's clock (Stage.render's: still in a hitstop, slow in slow motion), folded into a box that
// travels with the camera. So the field stands still in the world (the rider drives through the snow, it
// doesn't follow him), a frame allocates nothing, and a flake that leaves the box at the back comes back in at
// the front, growing from nothing as it comes in (FADE) rather than popping up in plain sight well short of
// the fog. Part of the scenery chunk: until it arrives there is none.

import * as THREE from 'three';
import type { Env, Weather } from './env';

/** A kind's count at share 1; the snow throws this many. */
const FULL = 160;
/** Share of a zone's count drawn on each quality tier (0 cheapest): T09 (3.3.128) doubles it on the top tier. */
export const TIER_SHARE = [0.4, 0.55, 0.7, 0.85, 1.5, 2];
/** The pool's size: the most any zone throws, on the top tier. */
export const MAX = FULL * TIER_SHARE[5];

/**
 * How close to the camera a particle may come and still be drawn, and from how far in it starts to shrink
 * toward that, in metres. §3.3.154: it used to vanish at NEAR in one frame, a flicker right in the view.
 */
const NEAR = 2.5;
const NEAR_FADE = 6;
/** Share of the box, at each face, over which a particle shrinks to nothing as it nears the face. */
export const FADE = 0.15;
const FADES: [number, number, number] = [FADE, FADE, FADE];

export interface Kind {
  /** How many on the top tier. */
  n: number;
  /** The box round the camera, in m: across, up, along. */
  box: [number, number, number];
  /** Where the box's middle is, above the camera. */
  lift: number;
  /** FADE across, up and along, if not FADE on each. */
  fade?: [number, number, number];
  /** World velocity, m/s, give or take `jitter` of it per particle. */
  vel: [number, number, number];
  jitter: number;
  /** Side-to-side sway, m. */
  sway: number;
  size: [number, number];
  /**
   * The most a particle may look, as its size over its distance from the lens (about 11 px on a 720 px screen
   * at 0.014). §3.3.154: at speed the near flakes were up to 40 px, streaming out of the middle of the view.
   */
  cap?: number;
  /** Spin, rad/s; gulls instead turn to where they fly and beat their wings. */
  spin: number;
  /** Falls as it is, leaning into the way the bikes go: rain (G18a). */
  streak?: boolean;
  /** Blinks, rad/s: lit on the upper part of a sine of this rate, out below it (fireflies). */
  blink?: number;
  geo: () => THREE.BufferGeometry;
  colors: (env: Env) => number[];
}

const cube = () => new THREE.BoxGeometry(1, 1, 1);

/** A leaf: a flat diamond, faced both ways (the material is fx.ts's one-sided one, so they share a program). */
function leaf(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.6, 0.4, 0, 0, 0, 0, 0.6, -0.4, 0, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]);
  return g;
}

/** A gull: two wings in a shallow V along x, swept back a little, faced both ways; its beat scales y. */
function gull(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  // body at the origin; each wing a quad from the body out to a tip raised 0.3 and swept back 0.25
  const p = [0, 0, 0.18, 0, 0, -0.18, 0.95, 0.3, -0.38, 0.95, 0.3, -0.2];
  const q = [0, 0, 0.18, 0, 0, -0.18, -0.95, 0.3, -0.38, -0.95, 0.3, -0.2];
  g.setAttribute('position', new THREE.Float32BufferAttribute([...p, ...q], 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 4, 6, 5, 4, 7, 6]);
  return g;
}

/** The rain is the wet chunk's (zones/wet.ts), put in by packs.ts. */
export const KINDS: Record<Exclude<Weather, null | 'rain'>, Kind> & { rain?: Kind } = {
  dust: {
    n: 110,
    box: [56, 4, 56],
    lift: -2.4,
    vel: [7, 0.3, 1.5],
    jitter: 0.35,
    sway: 0.4,
    size: [0.06, 0.15],
    spin: 5,
    geo: cube,
    colors: () => [0xe8cf9a, 0xd9b77e, 0xf2e2bc, 0xc9a26a],
  },
  leaves: {
    n: 90,
    box: [48, 16, 56],
    lift: 3,
    vel: [1.3, -1.5, 0.4],
    jitter: 0.4,
    sway: 1.4,
    size: [0.24, 0.36],
    spin: 3.2,
    geo: leaf,
    colors: (env) => env.leaves,
  },
  snow: {
    n: FULL,
    box: [44, 20, 56],
    lift: 4,
    vel: [0.7, -2.3, 0.2],
    jitter: 0.3,
    sway: 0.7,
    size: [0.09, 0.16],
    cap: 0.014,
    spin: 2,
    geo: cube,
    colors: () => [0xffffff, 0xf2f7ff, 0xe6eef8],
  },
  gulls: {
    n: 9,
    box: [150, 8, 150],
    lift: 9,
    // gulls hold their height: only a hill moves them through the top or the bottom, and a wide band there
    // would keep some of them small for good
    fade: [FADE, 0.05, FADE],
    vel: [5, 0, 5],
    jitter: 1,
    sway: 3,
    size: [1, 1.35],
    spin: 0,
    geo: gull,
    colors: () => [0x4a3f5e, 0x3d3552, 0x574a66],
  },
  // seed fluff on a meadow breeze: a few, slow, wandering, pale against the grass
  fluff: {
    n: 60,
    box: [48, 10, 56],
    lift: 0.5,
    vel: [0.9, 0.2, 0.3],
    jitter: 0.6,
    sway: 1.6,
    size: [0.06, 0.1],
    spin: 1.5,
    geo: cube,
    colors: () => [0xffffff, 0xfff6dc, 0xf1efe4],
  },
  // fireflies low over the grass, hardly drifting, each blinking in its own time; unlit, so they glow at night
  fireflies: {
    n: 70,
    box: [44, 5, 50],
    lift: -1.4,
    vel: [0.25, 0.12, 0.25],
    jitter: 1,
    sway: 1.1,
    size: [0.08, 0.13],
    spin: 1.2,
    blink: 1.7,
    geo: cube,
    colors: () => [0xe6ff7a, 0xc8f25a, 0xfff2a0],
  },
};

/** A particle's fixed start (in the box, from 0 to its size) and velocity, and a phase for its sway. */
interface Mote {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  phase: number;
}

/** A small seeded generator, so a zone's field looks the same every race (screenshots compare). */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Folds `v` into [0, l). */
const fold = (v: number, l: number) => v - l * Math.floor(v / l);
/** How much of its size a particle `u` into a box `l` deep keeps: none at a face, all of it `f` of `l` in. */
const edge = (u: number, l: number, f: number) => Math.min(1, Math.min(u, l - u) / (l * f));

export class WeatherPool {
  readonly mesh: THREE.InstancedMesh;
  private env: Env | null = null;
  private kind: Kind | null = null;
  private readonly motes: Mote[] = [];
  private readonly geos = new Map<Kind, THREE.BufferGeometry>();
  private readonly o = new THREE.Object3D();
  private readonly fwd = new THREE.Vector3();
  private readonly col = new THREE.Color();

  constructor() {
    // the same material as the hit sparks' (fx.ts), instance colours and all, so the same shader program
    this.mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), MAX);
    this.mesh.setColorAt(0, this.col.set(0xffffff));
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.name = 'weather';
    for (let i = 0; i < MAX; i++) this.motes.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, phase: 0 });
  }

  /** How many a zone shows on a tier. */
  static count(env: Env, tier: number): number {
    const k = env.weather && KINDS[env.weather];
    return k ? Math.min(MAX, Math.round(k.n * TIER_SHARE[Math.max(0, Math.min(5, tier))])) : 0;
  }

  /** Before each frame: a new zone draws its field afresh; then every particle is put where `t`, in s, says. */
  follow(cam: THREE.Camera, env: Env, tier: number, t: number): void {
    if (env !== this.env) this.zone(env);
    const k = this.kind;
    const n = WeatherPool.count(env, tier);
    this.mesh.visible = n > 0;
    if (!k || !n) return;
    const [bw, bh, bd] = k.box;
    const [fw, fh, fd] = k.fade ?? FADES;
    // the box sits a little ahead of the camera, where it looks, rather than round it
    cam.getWorldDirection(this.fwd);
    const cx = cam.position.x + this.fwd.x * bd * 0.3 - bw / 2;
    const cy = cam.position.y + k.lift - bh / 2;
    const cz = cam.position.z + this.fwd.z * bd * 0.3 - bd / 2;
    const { o } = this;
    for (let i = 0; i < n; i++) {
      const m = this.motes[i];
      const sway = Math.sin(t * 1.3 + m.phase) * k.sway;
      const u = fold(m.x + m.vx * t + sway - cx, bw);
      const v = fold(m.y + m.vy * t - cy, bh);
      const w = fold(m.z + m.vz * t + sway * 0.5 - cz, bd);
      o.position.set(u + cx, v + cy, w + cz);
      if (k.streak) {
        o.rotation.set(0, 0, 0);
        o.scale.setScalar(m.size);
      } else if (k.spin) {
        o.rotation.set(t * k.spin + m.phase, t * k.spin * 0.7 + m.phase * 2, 0);
        o.scale.setScalar(m.size);
      } else {
        // a gull heads where it flies, banks into its sway, and beats its wings now and then
        o.rotation.set(0, Math.atan2(m.vx, m.vz), Math.cos(t * 1.3 + m.phase) * 0.35);
        const beat = Math.sin(t * 7 + m.phase * 5);
        o.scale.set(m.size, m.size * (Math.sin(t * 0.6 + m.phase) > 0.3 ? 1 + beat * 1.4 : 1), m.size);
      }
      o.scale.multiplyScalar(Math.min(edge(u, bw, fw), edge(v, bh, fh), edge(w, bd, fd)));
      // a firefly is lit for a little over a third of its beat, swelling in and out
      if (k.blink) o.scale.multiplyScalar(Math.max(0, Math.sin(t * k.blink + m.phase * 3) - 0.45) / 0.55);
      // one right by the lens would fill the screen with a flat square: it shrinks to nothing as it comes in
      const d = o.position.distanceTo(cam.position);
      if (d < NEAR_FADE) o.scale.multiplyScalar(Math.max(0, (d - NEAR) / (NEAR_FADE - NEAR)));
      if (k.cap && o.scale.x > d * k.cap) o.scale.multiplyScalar((d * k.cap) / o.scale.x);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** A zone's field: its shape and colours, and every particle's start, the same for that zone every time. */
  private zone(env: Env): void {
    this.env = env;
    this.kind = (env.weather && KINDS[env.weather]) || null;
    const k = this.kind;
    if (!k) return;
    let geo = this.geos.get(k);
    if (!geo) this.geos.set(k, (geo = k.geo()));
    this.mesh.geometry = geo;
    const rnd = lcg(k.n * 7919 + k.box[0]);
    const colors = k.colors(env);
    const [vx, vy, vz] = k.vel;
    const j = (v: number) => v * (1 + (rnd() * 2 - 1) * k.jitter);
    for (let i = 0; i < MAX; i++) {
      const m = this.motes[i];
      m.x = rnd() * k.box[0];
      m.y = rnd() * k.box[1];
      m.z = rnd() * k.box[2];
      m.size = k.size[0] + rnd() * (k.size[1] - k.size[0]);
      m.phase = rnd() * Math.PI * 2;
      if (k.spin) {
        m.vx = j(vx);
        m.vy = j(vy);
        m.vz = j(vz);
      } else {
        // gulls each go their own way, at much the same speed
        const a = rnd() * Math.PI * 2;
        const v = Math.hypot(vx, vz) * (0.8 + rnd() * 0.4);
        m.vx = Math.cos(a) * v;
        m.vy = 0;
        m.vz = Math.sin(a) * v;
      }
      this.mesh.setColorAt(i, this.col.set(colors[i % colors.length]));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    for (const g of this.geos.values()) g.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
