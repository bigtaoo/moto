// The rain's look (G18a): the drops falling, the standing water on the road, the drops ringing on it, and the
// spray off whoever rides through. The slate sky is daytime.ts's.

import * as THREE from 'three';
import type { Hazard, Rider } from '../../sim/types';
import type { World } from '../../sim/world';
import type { Env } from '../env';
import type { Fx } from '../fx';
import { mine } from '../me';
import { toWorld } from '../road';
import { sfx } from '../audio';
import { shared } from '../toon';
import type { Kind } from '../weather';

/** The falling rain: long thin streaks, fast, near the camera (a kind of weather.ts's). */
export const RAIN: Kind = {
  n: 160,
  box: [26, 13, 34],
  lift: 1.5,
  vel: [1.2, -19, -5],
  jitter: 0.12,
  sway: 0,
  size: [0.7, 1.15],
  spin: 1,
  streak: true,
  geo: () => new THREE.BoxGeometry(0.022, 1, 0.022).rotateX(-0.5),
  colors: (env) => (env.time === 'night' ? [0x7386a8, 0x5f7296] : [0xe6eef5, 0xcfdce8, 0xb9c9d8]),
};

/** Rings at once, near the player, and how long one lives, s. */
const RINGS = 22;
const RING_LIFE = 0.55;
/** The spray's beat, s, and how far off a rider in the water is still worth it, m. */
const BEAT = 0.05;
const NEAR = 45;
/** Points round a puddle's edge. */
const AROUND = 26;

let ringGeo: THREE.BufferGeometry | null = null;
const o = new THREE.Object3D();
const v = new THREE.Vector3();

/** How far the edge stands off a true oval at angle `a`: lumpy, never the same twice, never past the sim's box. */
const lump = (a: number, phase: number) =>
  0.93 + 0.05 * Math.sin(a * 3 + phase) + 0.035 * Math.sin(a * 5 - phase * 1.7);

/** Every puddle of the race in one mesh: a pale rim, the sky lying in it, a streak or two of light. */
function pools(w: World, env: Env): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const night = env.time === 'night';
  const rim = new THREE.Color(night ? 0x7f95bd : 0xe8f1f8);
  const wet = new THREE.Color(env.sky).lerp(new THREE.Color(night ? 0x35507e : 0x4d6a86), night ? 0.75 : 0.62);
  const mid = wet.clone().lerp(rim, night ? 0.22 : 0.3);
  const glint = new THREE.Color(night ? 0xb9cbea : 0xffffff);
  for (const h of w.hazards) {
    if (h.kind !== 'puddle') continue;
    const len = h.len ?? 0;
    // a point of the oval at angle `a`, `k` of the way out: squarer than an ellipse, so it fills the sim's box
    const at = (a: number, k: number, y: number): [number, number, number] => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const q = k * lump(a, h.phase);
      const x = h.cx + Math.sign(c) * Math.abs(c) ** 0.72 * (h.w / 2) * q;
      const z = h.z + len / 2 + Math.sign(s) * Math.abs(s) ** 0.72 * (len / 2) * q;
      toWorld(x, y, z, v);
      return [v.x, v.y, v.z];
    };
    const band = (k0: number, k1: number, y: number, c0: THREE.Color, c1: THREE.Color, from = 0, n = AROUND) => {
      for (let i = from; i < from + n; i++) {
        const a = (i / AROUND) * Math.PI * 2;
        const b = ((i + 1) / AROUND) * Math.PI * 2;
        const p = [at(a, k0, y), at(b, k0, y), at(b, k1, y), at(a, k1, y)];
        const c = [c0, c0, c1, c1];
        for (const j of [0, 2, 1, 0, 3, 2]) {
          pos.push(...p[j]);
          col.push(c[j].r, c[j].g, c[j].b);
        }
      }
    };
    band(0, 0.55, 0.035, mid, wet);
    band(0.55, 0.9, 0.035, wet, wet);
    band(0.9, 1, 0.035, rim, rim);
    band(0.7, 0.76, 0.045, glint, glint, 2, 5);
    band(0.52, 0.57, 0.045, glint, glint, 16, 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** The puddles near the player this frame. Kept, as everything `update` needs: it runs every frame, and an array and
 *  thirty closures a frame were 3 kB for the collector (§3.3.218). */
const near: Hazard[] = [];
/** The `s`-th throw for ring `i` on its `n`-th time round, 0..1. */
function dice(n: number, i: number, s: number): number {
  const q = Math.sin(n * 12.9898 + i * 78.233 + s) * 43758.5453;
  return q - Math.floor(q);
}
function inPool(r: Rider): boolean {
  for (const h of near) if (r.z > h.z && r.z < h.z + (h.len ?? 0) && Math.abs(r.x - h.cx) < h.w / 2) return true;
  return false;
}

/** One race's water: call `update` every frame. */
export class Water {
  readonly group = new THREE.Group();
  private readonly rings: THREE.InstancedMesh;
  private t = 0;
  private beat = 0;
  private was = false;

  constructor(
    private readonly env: Env,
    w: World,
  ) {
    const m = new THREE.Mesh(
      pools(w, env),
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true }),
    );
    m.frustumCulled = false; // one mesh for the whole road
    ringGeo ??= shared(new THREE.RingGeometry(0.8, 1, 12).rotateX(-Math.PI / 2));
    this.rings = new THREE.InstancedMesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: env.time === 'night' ? 0x9fb4da : 0xffffff }),
      RINGS,
    );
    this.rings.frustumCulled = false;
    this.group.add(m, this.rings);
  }

  update(w: World, dt: number, fx: Fx): void {
    this.t += dt;
    const me = mine(w);
    near.length = 0;
    for (const h of w.hazards) if (h.kind === 'puddle' && h.z > me.z - 12 && h.z < me.z + 70) near.push(h);
    // the drops: each ring opens at a spot of its own, picked anew every time round
    for (let i = 0; i < RINGS; i++) {
      const u = this.t / RING_LIFE + i / RINGS;
      const n = Math.floor(u);
      const k = u - n;
      const h = near[i % Math.max(1, near.length)];
      if (h) {
        toWorld(
          h.cx + (dice(n, i, 1) - 0.5) * h.w * 0.7,
          0.05,
          h.z + (h.len ?? 0) * (0.15 + 0.7 * dice(n, i, 2)),
          o.position,
        );
        o.scale.setScalar(0.06 + 0.3 * k);
      } else o.scale.setScalar(0);
      o.updateMatrix();
      this.rings.setMatrixAt(i, o.matrix);
    }
    this.rings.instanceMatrix.needsUpdate = true;
    // the spray
    this.beat += dt;
    const splash = this.beat >= BEAT;
    if (splash) this.beat = 0;
    let wading = false;
    for (const r of w.riders) {
      if (r.state !== 'ride' || r.airT > 0 || Math.abs(r.z - me.z) > NEAR) continue;
      if (!inPool(r)) continue;
      if (r === me) wading = true;
      if (splash) fx.spray(r.x, r.z, r.speed, r.wet ? 6 : 3, Math.random, this.env.time === 'night');
    }
    if (wading && !this.was) sfx.ui('splash', 0.5);
    this.was = wading;
  }
}
