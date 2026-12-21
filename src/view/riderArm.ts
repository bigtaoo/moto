// One arm of the dummy on its ride (rider.ts), in two pieces: the upper arm hangs from the shoulder and
// the forearm from the elbow, so the elbow bends. It was one rigid piece from shoulder to fist, swung
// round the shoulder like a stick (§3.3.161). A pose is the upper arm's pitch and yaw, as before, plus
// how far the elbow is bent; the forearm does not follow the upper arm stiffly but is dragged behind it
// when it turns and springs back to the pose's bend, overshooting a little -- the upper arm leads, the
// forearm catches up a beat later. All view: the sim never sees an arm.

import * as THREE from 'three';

/** Shoulder to elbow, and elbow to the middle of the fist (the stick was 0.64 m to the fist). */
export const UPPER = 0.32;
export const FORE = 0.32;
/** The elbow on the handlebar: bent a little, as anyone riding holds a bar. */
export const BAR_BEND = 0.5;

/** Share of the upper arm's turn the forearm is dragged back by (1 = it keeps its own heading). */
const DRAG = 0.7;
/** The elbow's spring: stiffness and damping (about 16 rad/s, damped a bit over half: one small overshoot). */
const K = 260;
const C = 18;
/** How far the elbow folds (it never bends backwards), and how far the forearm may trail sideways. */
const MAX_BEND = 2.4;
const MAX_SIDE = 0.6;

export class RiderArm {
  /** The bones: the upper arm (on the shoulder) and the forearm (on the elbow). */
  readonly upper = new THREE.Group();
  readonly fore = new THREE.Group();
  /** Where a weapon is held: the fist. */
  readonly hand = new THREE.Object3D();
  /** The pose asked for: the upper arm's pitch and yaw (the stick's angles), and the elbow's bend. */
  private ax = 0;
  private ay = 0;
  private want = BAR_BEND;
  /** The share of the bend the upper arm drops by, so the fist stays about on the line it was on. */
  private keep = 0.5;
  /** Holding the handlebar (steering and braking move it), or busy (a swing, the cheer). */
  onBar = true;
  /** The elbow as it is: bend and its speed, the forearm's sideways trail and its speed. */
  private bend = BAR_BEND;
  private bendV = 0;
  private side = 0;
  private sideV = 0;
  /** The upper arm's angles last frame, for how far it turned. */
  private lastX = 0;
  private lastY = 0;

  /** `simSide`: -1 the dummy's left arm, 1 its right (sim +x is local -x). */
  constructor(simSide: 1 | -1) {
    this.upper.position.set(-simSide * 0.27, 0.46, 0);
    this.fore.position.z = UPPER;
    this.hand.position.z = FORE;
    this.upper.add(this.fore);
    this.fore.add(this.hand);
  }

  /** The pose to go to: upper-arm pitch and yaw (rad, 'YXZ'), elbow bend (0 straight), and whether it is on the bar. */
  pose(ax: number, ay: number, bend: number, onBar = false, keep = 0.5): void {
    this.ax = ax;
    this.ay = ay;
    this.want = bend;
    this.onBar = onBar;
    this.keep = keep;
  }

  /** Straight into the pose with nothing moving (a new rider, or a model that is not updated). */
  snap(): void {
    this.bend = this.want;
    this.bendV = this.side = this.sideV = 0;
    this.lastX = this.ax + this.want * this.keep;
    this.lastY = this.ay;
    this.apply(this.lastX, this.ay);
  }

  /** A jolt (a blow landing): the forearm flops and springs back. */
  jolt(v: number): void {
    this.bendV += v;
    this.sideV += v * 0.6;
  }

  /** `extra`: bend added on top of the pose (steering, braking), only while the hand is on the bar. */
  update(dt: number, extra = 0): void {
    const h = Math.min(dt, 0.05);
    const want = Math.max(0, Math.min(MAX_BEND, this.want + (this.onBar ? extra : 0)));
    const ux = this.ax + want * this.keep;
    const uy = this.ay;
    if (h <= 0) return this.apply(ux, uy);
    // the upper arm turned: the forearm keeps most of its own heading for now, so against the upper arm
    // it swings the other way (an arm swinging down folds, one swinging up straightens)
    this.bend += (ux - this.lastX) * DRAG;
    this.side -= (uy - this.lastY) * DRAG;
    this.lastX = ux;
    this.lastY = uy;
    this.bendV += (K * (want - this.bend) - C * this.bendV) * h;
    this.bend += this.bendV * h;
    this.sideV += (-K * this.side - C * this.sideV) * h;
    this.side += this.sideV * h;
    // the elbow is a hinge with stops: it bounces off them instead of bending backwards
    if (this.bend < 0) {
      this.bend = 0;
      if (this.bendV < 0) this.bendV *= -0.3;
    } else if (this.bend > MAX_BEND) {
      this.bend = MAX_BEND;
      if (this.bendV > 0) this.bendV *= -0.3;
    }
    if (Math.abs(this.side) > MAX_SIDE) {
      this.side = Math.sign(this.side) * MAX_SIDE;
      this.sideV *= -0.3;
    }
    this.apply(ux, uy);
  }

  private apply(ux: number, uy: number): void {
    this.upper.rotation.set(ux, uy, 0, 'YXZ');
    // folding the elbow lifts the fist towards the shoulder (+y of the upper arm's frame)
    this.fore.rotation.set(-this.bend, this.side, 0, 'YXZ');
  }
}
