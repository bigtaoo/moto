// How a rider comes off under each of the licence classes' weapons (G17), one fall apiece: plucked up by the head,
// twirled like a baton, squashed flat and popped back into the air, legs from under it and round and round on its
// back, or over backwards like a plank. View only, as the ragdoll is: a fall writes the body's points itself for as
// long as it lasts (src/view/ragdoll.ts `stunt`), and whatever speed they have then is the tumble's to go on with.
// How long a rider is down is the sim's, and no fall changes it.

import * as THREE from 'three';
import type { NewArm } from '../sim/arms';
import type { DollBody } from './dollBody';
import type { Ragdoll } from './ragdoll';
import { heightAt } from './road';

type P = readonly [number, number, number];
/** Head, shoulders, pelvis, elbow and hand twice, knee and foot twice (src/view/getup.ts), upright and facing +z. */
type Shape = readonly P[];

/** Both sides of a body from its left (-x) one. */
const both = (el: P, hand: P, knee: P, foot: P): Shape => {
  const m = ([x, y, z]: P): P => [-x, y, z];
  return [
    [0, 1.94, 0.02],
    [-0.27, 1.64, 0],
    [0.27, 1.64, 0],
    [0, 1.1, 0],
    el,
    hand,
    m(el),
    m(hand),
    knee,
    foot,
    m(knee),
    m(foot),
  ];
};
const BOARD = both([-0.33, 1.35, 0], [-0.31, 1.05, 0.02], [-0.11, 0.66, 0], [-0.11, 0.24, 0]);
const BATON = both([-0.24, 1.95, 0], [-0.13, 2.26, 0], [-0.1, 0.66, 0], [-0.08, 0.22, 0]);
const STAR = both([-0.56, 1.72, 0], [-0.86, 1.86, 0], [-0.36, 0.72, 0], [-0.62, 0.36, 0]);
const HANG = both([-0.36, 1.88, 0.06], [-0.18, 2.16, 0.06], [-0.13, 0.66, 0.04], [-0.14, 0.25, -0.04]);

const n = new THREE.Vector3();
const was = new THREE.Vector3();
const q = new THREE.Quaternion();
const turn = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const STEP = 1 / 60;

const smooth = (k: number): number => {
  const c = Math.max(0, Math.min(1, k));
  return c * c * (3 - 2 * c);
};

/** What a fall says as it goes: a slam, a pop. */
export interface Heard {
  slam(x: number, z: number, v: number): void;
  pop(x: number, z: number): void;
}

/** One rider's fall, from the blow to the get-up. */
export class Fall {
  /** Seconds since the blow. */
  t = 0;
  private body: DollBody | null = null;
  private readonly c = new THREE.Vector3();
  private readonly put = new THREE.Vector3();
  /** Which way it was knocked, and what is left of its speed. */
  private readonly side: number;
  private v: number;
  private vx: number;
  private hits = 0;
  private readonly limb: THREE.Vector3[] = [];

  constructor(
    readonly arm: NewArm,
    private readonly rag: Ragdoll,
    speed: number,
    vx: number,
    private readonly heard: Heard,
  ) {
    this.v = Math.max(5, speed * 0.85);
    this.vx = vx;
    this.side = vx < 0 ? -1 : 1;
    const step = (b: DollBody, dt: number): boolean => this.step(b, dt);
    this.mine = step;
    rag.stunt = step;
  }
  private readonly mine: (b: DollBody, dt: number) => boolean;

  /** The points it moves, for what is stuck to them; null before the first frame and once the body is away. */
  get points(): readonly THREE.Vector3[] | null {
    return this.rag.active ? (this.body?.p ?? null) : null;
  }

  /** Whether it still has the body. */
  get on(): boolean {
    return this.rag.active && this.rag.stunt === this.mine;
  }

  /** Every frame, whoever has the body: a squashed one is let out again. */
  after(): void {
    if (this.arm !== 'hammer') return;
    const g = this.rag.group;
    const s = this.on ? this.squash() : 1;
    g.scale.y = s;
    // the group's own floor is the world's: hold the road where it is
    g.position.y = s === 1 ? 0 : heightAt(this.c.z) * (1 - s);
  }

  private step(body: DollBody, dt: number): boolean {
    if (!this.body) {
      this.body = body;
      this.c.copy(body.pelvis);
      this.put.copy(body.pelvis);
      for (const p of body.p) this.limb.push(p.clone());
    }
    if (dt <= 0) return true;
    this.t += dt;
    // the player leaning the slide moved the body since: go with it
    this.c.x = body.onRoad(this.c.x + body.pelvis.x - this.put.x + this.vx * dt);
    this.c.z += body.pelvis.z - this.put.z + this.v * dt;
    this.vx *= Math.max(0, 1 - 2.2 * dt);
    const more = this[this.arm](dt);
    this.put.copy(body.pelvis);
    return more;
  }

  private slow(rate: number, dt: number): void {
    this.v *= Math.max(0, 1 - rate * dt);
  }

  /** Something hit the road for the `k`th time. */
  private slam(k: number, v: number): void {
    if (this.hits >= k) return;
    this.hits = k;
    this.heard.slam(this.c.x, this.c.z, v);
  }

  /** Puts the body in `shape`, turned by `q` about the shape's (0, `pivot`, 0), which goes to `c`. */
  private pose(shape: Shape, pivot: number, dt: number, move?: (i: number, v: THREE.Vector3) => void): void {
    const body = this.body as DollBody;
    const k = Math.min(1, STEP / dt);
    // out of the pose it rode in over the first moment
    const ease = smooth(this.t / 0.12);
    for (let i = 0; i < shape.length; i++) {
      n.set(shape[i][0], shape[i][1], shape[i][2]);
      move?.(i, n);
      n.y -= pivot;
      n.applyQuaternion(q).add(this.c);
      if (n.y < 0.1) n.y = 0.1;
      was.copy(body.p[i]);
      n.lerpVectors(was, n, 0.25 + 0.75 * ease);
      was.lerpVectors(n, was, k);
      body.set(i, n, was);
    }
  }

  /** Stuck to the cup by the head, hauled up, legs pedalling, and let go. */
  private plunger(dt: number): boolean {
    const t = this.t;
    this.slow(1.1, dt);
    if (t > 0.95) {
      if (this.hits < 1) {
        this.hits = 1;
        this.heard.pop(this.c.x, this.c.z);
      }
      return false;
    }
    // two tugs before it comes away
    const tug = 0.16 * Math.max(0, Math.sin(t * 22)) * (t < 0.3 ? 1 : 0);
    this.c.y = 1.94 + tug + 1.75 * smooth((t - 0.26) / 0.5);
    q.setFromAxisAngle(X, 0.2 * Math.sin(t * 9)).multiply(
      turn.setFromAxisAngle(Z, 0.28 * Math.sin(t * 13) * this.side),
    );
    this.pose(HANG, 1.94, dt, (i, p) => {
      if (i >= 8) {
        const s = Math.sin(t * 26 + (i >= 10 ? Math.PI : 0));
        p.z += s * (i % 2 ? 0.34 : 0.2);
        p.y += Math.max(0, s) * 0.16;
      }
    });
    return true;
  }

  /** Stiff, arms overhead, round and round across the road like a thrown baton. */
  private baguette(dt: number): boolean {
    const t = this.t;
    this.slow(0.5, dt);
    this.c.y = 1.25 + 6.6 * t - 7.6 * t * t;
    q.setFromAxisAngle(Z, -this.side * 15 * t);
    this.pose(BATON, 1.2, dt);
    return t < 0.98;
  }

  /** Flat on the road like a dropped pancake, then back into shape and into the air. */
  private hammer(dt: number): boolean {
    const t = this.t;
    if (t < FLAT) {
      this.slam(1, 14);
      this.slow(1.6, dt);
      this.c.y = 0.35;
      q.setFromAxisAngle(Y, 0.6 * t * this.side).multiply(turn.setFromAxisAngle(X, (Math.PI / 2) * smooth(t / 0.07)));
      this.pose(STAR, 1.1, dt);
      return true;
    }
    if (this.hits < 2) {
      this.hits = 2;
      this.v = Math.max(this.v, 9);
      this.heard.pop(this.c.x, this.c.z);
    }
    const u = t - FLAT;
    this.c.y = 0.6 + 14.5 * u - 10 * u * u;
    q.setFromAxisAngle(Y, 9 * u * this.side).multiply(
      turn.setFromAxisAngle(X, (Math.PI / 2) * (1 - smooth(u / 0.2)) - 2.2 * u),
    );
    this.pose(STAR, 1.1, dt, (i, p) => {
      if (i >= 4) p.y += 0.12 * Math.sin(t * 30 + i);
    });
    return u < 1.05;
  }

  /** How tall the hammer has it: a tenth, then a spring's way back to all of it. */
  private squash(): number {
    const u = this.t - FLAT;
    if (u < 0) return Math.max(0.16, 1 - this.t * 14) + 0.03 * Math.sin(this.t * 40);
    return u > 0.8 ? 1 : 1 - Math.exp(-5 * u) * Math.cos(17 * u) * 0.84;
  }

  /** Feet gone from under it, down on its back, and round and round with its legs in the air. */
  private mop(dt: number): boolean {
    const t = this.t;
    this.slow(t < 0.4 ? 0.2 : 0.95, dt);
    this.c.y = Math.max(0.2, 1.1 + 3.2 * t - 11 * t * t);
    if (this.c.y <= 0.2) this.slam(1, 6);
    const spin = 15 * Math.max(0, t - 0.2);
    q.setFromAxisAngle(Y, (this.side * spin) / (1 + 0.42 * Math.max(0, t - 0.2))).multiply(
      turn.setFromAxisAngle(X, (-Math.PI / 2) * smooth(t / 0.32)),
    );
    const wave = Math.max(0.25, Math.min(1, this.v / 8));
    this.pose(BOARD, 1.1, dt, (i, p) => {
      const s = Math.sin(t * 17 + i * 1.3) * wave;
      if (i >= 8) {
        // up in the air: thighs first, then the shins, pedalling
        if (i % 2) p.set(Math.sign(p.x) * 0.26, 0.98 - 0.12 * s, 0.82);
        else p.set(Math.sign(p.x) * 0.19, 0.92 + 0.14 * s, 0.42);
      } else if (i >= 4) {
        if (i % 2) p.set(Math.sign(p.x) * 0.72, 1.86 + 0.1 * s, 0.44 + 0.2 * s);
        else p.set(Math.sign(p.x) * 0.5, 1.7, 0.16);
      }
    });
    return true;
  }

  /** Struck dumb: rigid, humming, and over backwards in one piece. */
  private sign(dt: number): boolean {
    const t = this.t;
    this.slow(t < TIP ? 0.4 : 1.15, dt);
    const k = Math.min(1, t / TIP);
    let lean = (Math.PI / 2) * k * k * k;
    if (k === 1) {
      this.slam(1, 11);
      // rocks on its heels and its head before it lies still
      const u = t - TIP;
      lean -= 0.3 * Math.abs(Math.sin(u * 11)) * Math.exp(-4.5 * u);
      if (u > 0.29) this.slam(2, 5);
    }
    // hums like the post it was hit with
    const hum = 0.05 * Math.sin(t * 75) * Math.exp(-3.5 * t);
    q.setFromAxisAngle(Y, this.side * 0.35 * smooth(t / 1.6)).multiply(turn.setFromAxisAngle(X, -lean));
    q.multiply(turn.setFromAxisAngle(Z, hum));
    this.c.y = 0.12 + 1.1 * Math.cos(lean);
    this.pose(BOARD, 1.1, dt);
    return true;
  }
}

/** Seconds the hammer leaves it flat, and the plank takes to come down. */
const FLAT = 0.42;
const TIP = 0.62;
