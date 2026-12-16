// Wheel marks on the road (S10, doc 3.3.104): a thin dark line behind a scooter that is turning hard, taking a
// sharp bend fast or braking hard, and a wide scrape where a thrown one slides along on its side. Each mark is
// a short flat strip laid with place(), so it lies on the bends, the hills and the banking the view draws
// (3.3.99) like everything else on the road. One instanced mesh, a ring buffer whose size follows the quality
// tier as it moves during a race (the oldest strip is reused); a strip fades out over its last seconds. Only
// riders near the player mark the road, so rivals out of sight don't use up the strips.
//
// The strips multiply the road under them rather than paint over it: a mark darkens tarmac, snow and sand
// alike, and fading it is just its colour going back to white. The fog takes them back to white too, so a mark
// far down the road goes into the fog with the road under it.

import * as THREE from 'three';
import type { World } from '../sim/world';
import { TICK_HZ } from '../sim/config';
import { centreX, place, rampLift } from './road';
import { mine } from './me';

/** How long a mark lasts, and the last part of that over which it fades (s). */
const LIFE = 7;
const FADE = 2.5;
/** A strip is laid once the wheel is this far past the last one (m), and a jump this long starts a new line. */
const STEP = 0.8;
const BREAK = 3;
/** The rear wheel, this far behind the rider's sim point (m). */
const BACK = 0.55;
/** Strip widths (m), and how dark (the multiplier on the road's colour). */
const SKID = { w: 0.14, c: new THREE.Color(0.42, 0.42, 0.44) };
const SCRAPE = { w: 0.42, c: new THREE.Color(0.36, 0.33, 0.31) };
/** When a riding scooter leaves a mark: sideways speed, bend pull (v^2 * curvature) and braking speed. */
const TURN = { vx: 5.2, min: 14 };
const BEND = 5.5; // m/s^2
const BRAKE = 20; // m/s
/** One skid is at most this long (m): past it the tyre has bitten, and the rider must ease off to make another. */
const RUN = 22;
/** A sliding scooter scrapes above this speed (m/s). */
const SLIDE = 2.5;

/** Strips kept, by quality tier (tier 0 has none, and draws none). */
const CAP = [0, 48, 96, 160, 256, 256];
const CAP_MAX = 256;
/** Riders mark the road only this far behind and ahead of the player (m). */
const NEAR = { back: 40, ahead: 140 };

const WHITE = new THREE.Color(1, 1, 1);

export class Skids {
  readonly mesh: THREE.InstancedMesh;
  /** Strips kept at the current tier (0: none drawn, none laid). */
  private cap = -1;
  /** Per strip: when it was laid (s), and its full colour. */
  private readonly born: Float32Array;
  /** Per strip: 1 skid, 2 scrape, 0 faded out. */
  readonly kind: Uint8Array;
  private next = 0;
  /**
   * No later than the oldest live strip's `born` (Infinity with none): while even that one is short of its
   * fade, fade() has nothing to do and skips the walk over every strip (§3.3.120).
   */
  private oldest = Infinity;
  /** Strips laid so far, up to the cap (also what the mesh draws). */
  used = 0;
  private now = 0;
  /** Per rider: where its current line last ended, NaN when it isn't drawing one. */
  private lx: number[] = [];
  private lz: number[] = [];
  /** Per rider: how long the skid it is laying has got (m); a scrape has no limit. */
  private run: number[] = [];
  /** Per rider: what it was marking last frame (a change starts a new line). */
  private was: number[] = [];
  private readonly o = new THREE.Object3D();
  private readonly c = new THREE.Color();

  constructor(tier: number) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      blending: THREE.MultiplyBlending,
      premultipliedAlpha: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    // three's fog, but toward white: a multiplied strip that is white changes nothing. The fog's colour is a
    // uniform; a macro just before three's fog code stands white in for it.
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <fog_fragment>',
        '#define fogColor vec3( 1.0 )\n#include <fog_fragment>',
      );
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, CAP_MAX);
    this.mesh.count = 0;
    // the strips are spread along the whole course: three's bounding sphere would be measured once and go stale
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1; // over the road, under the riders' transparent bits
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, WHITE);
    this.mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
    this.born = new Float32Array(CAP_MAX);
    this.kind = new Uint8Array(CAP_MAX);
    this.setTier(tier);
  }

  /** The quality tier, which may move during a race: fewer strips kept, or (tier 0) none at all. */
  setTier(tier: number): void {
    const cap = CAP[Math.max(0, Math.min(CAP.length - 1, tier))];
    if (cap === this.cap) return;
    this.cap = cap;
    this.mesh.visible = cap > 0;
    if (cap === 0) return this.reset();
    if (this.next >= cap) this.next = 0;
    this.used = this.mesh.count = Math.min(this.used, cap);
  }

  /** A rerun of the race (the highlight): the road starts clean. */
  reset(): void {
    this.used = this.next = this.mesh.count = 0;
    this.oldest = Infinity;
    this.lx = [];
    this.lz = [];
    this.run = [];
    this.was = [];
  }

  /** One frame: lays new strips behind every rider that is marking the road, and fades the old ones. */
  update(w: World, dt: number): void {
    if (this.cap === 0) return;
    this.now += dt;
    const ramps = w.road.ramps;
    const pz = mine(w).z;
    for (let i = 0; i < w.riders.length; i++) {
      const r = w.riders[i];
      let mark = 0; // 0 none, 1 skid, 2 scrape
      let x = r.x;
      let z = r.z;
      if (r.z < pz - NEAR.back || r.z > pz + NEAR.ahead) {
        // out of sight: leaves nothing
      } else if (r.state === 'down') {
        x = r.bikeX;
        z = r.bikeZ;
        if (r.bikeV > SLIDE) mark = 2;
      } else if (r.state === 'ride' && r.airT <= 0) {
        z -= BACK;
        const vz = (r.z - r.pz) * TICK_HZ;
        const vx = (r.x - r.px) * TICK_HZ;
        const k = (centreX(z + 12) - 2 * centreX(z) + centreX(z - 12)) / 144;
        if (
          rampLift(ramps, x, r.z) === 0 &&
          ((Math.abs(vx) > TURN.vx && vz > TURN.min) || vz * vz * Math.abs(k) > BEND || (r.braking && vz > BRAKE))
        )
          mark = 1;
      }
      if (mark !== this.was[i]) {
        // a skid turning into a scrape (a crash) starts a new line where the scooter is, not from the tyre
        this.was[i] = mark;
        this.lx[i] = NaN;
        this.run[i] = 0;
      }
      if (!mark) continue;
      if (mark === 1 && (this.run[i] ?? 0) > RUN) continue;
      const ox = this.lx[i];
      const oz = this.lz[i];
      if (ox === undefined || Number.isNaN(ox)) {
        this.lx[i] = x;
        this.lz[i] = z;
        continue;
      }
      const dx = x - ox;
      const dz = z - oz;
      const d = Math.hypot(dx, dz);
      if (d < STEP) continue;
      if (d < BREAK) this.lay(ox, oz, dx, dz, d, mark);
      this.run[i] = (this.run[i] ?? 0) + d;
      this.lx[i] = x;
      this.lz[i] = z;
    }
    this.fade();
  }

  private lay(x: number, z: number, dx: number, dz: number, len: number, kind: number): void {
    const i = this.next;
    const o = this.o;
    // world x runs the other way from sim x (road.ts), hence the turn's sign
    place(o, x + dx / 2, 0.03, z + dz / 2, Math.atan2(-dx, dz));
    o.scale.set(kind === 2 ? SCRAPE.w : SKID.w, 1, len + 0.08);
    o.updateMatrix();
    this.mesh.setMatrixAt(i, o.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.born[i] = this.now;
    this.oldest = Math.min(this.oldest, this.now);
    this.kind[i] = kind;
    this.mesh.setColorAt(i, kind === 2 ? SCRAPE.c : SKID.c);
    const ic = this.mesh.instanceColor;
    if (ic) ic.needsUpdate = true;
    this.next = (i + 1) % this.cap;
    this.used = Math.min(this.cap, this.used + 1);
    this.mesh.count = this.used;
  }

  /** Strips in their last FADE seconds go back toward white (no change to the road); a gone one is kind 0. */
  private fade(): void {
    if (this.now - this.oldest < LIFE - FADE) return;
    let changed = false;
    let oldest = Infinity;
    for (let i = 0; i < this.used; i++) {
      if (this.kind[i] === 0) continue;
      const age = this.now - this.born[i];
      if (age < LIFE - FADE) {
        oldest = Math.min(oldest, this.born[i]);
        continue;
      }
      const t = Math.min(1, (age - (LIFE - FADE)) / FADE);
      this.c.copy(this.kind[i] === 2 ? SCRAPE.c : SKID.c).lerp(WHITE, t);
      this.mesh.setColorAt(i, this.c);
      if (t >= 1)
        this.kind[i] = 0; // white even if a long frame jumped past the fade
      else oldest = Math.min(oldest, this.born[i]);
      changed = true;
    }
    this.oldest = oldest;
    if (changed && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
