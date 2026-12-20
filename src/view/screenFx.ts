// The screen effects of one race (S10, doc 3.3.104): the overlay (speed lines, vignette, hit flash) and the wheel
// marks. A lazy chunk of its own (screenFxLoad.ts); a race built before it lands simply has none. Reads the
// World; never writes to it.
//
// Tied to the quality tier, which the governor may move mid-race: tier 0 draws none of it (and makes no marks),
// the lower tiers fewer lines and fewer marks. With reduced motion (motion.ts) there are no speed lines and
// no hit flash (a sudden full-screen change, §3.3.120); the vignette and the marks stay. Nor are there speed
// lines in the highlight, which is filmed from the side.

import * as THREE from 'three';
import type { World } from '../sim/world';
import type { Stage } from './stage';
import { MOTION } from './motion';
import { toWorld } from './road';
import { LINES_MAX, ScreenOverlay } from './screenOverlay';
import { Skids } from './skids';
import { mine } from './me';

/** Speed lines by tier. */
const LINES = [0, 14, 22, 30, LINES_MAX, LINES_MAX];
/**
 * The lines start at the first share of the rider's own top speed and are full at the second (§3.3.154: was 20
 * and 30 m/s flat, so a stock scooter at its top already had 86% and an upgraded one was full all race). Now
 * any scooter cruising at its top shows about 80%, and a slipstream or a downhill past it shows more.
 */
const FAST = [0.6, 1.1];
/** A flash's strength at its height, and how long it takes to go (s). */
const FLASH = { peak: 0.5, fade: 0.28 };
/** How far ahead the lines stream from (m), and how far the vanishing point may wander from the middle. */
const AHEAD = 70;
const VP_MAX = 0.55;

export class RaceFx {
  readonly group = new THREE.Group();
  readonly overlay = new ScreenOverlay();
  readonly skids: Skids;
  private speed = 0;
  private time = 0;
  private flashK = 0;
  private readonly vp = new THREE.Vector2();
  private readonly v = new THREE.Vector3();

  constructor(private readonly stage: Stage) {
    this.skids = new Skids(stage.tier);
    this.group.add(this.overlay.mesh, this.skids.mesh);
  }

  /** The player was hit (`k` below 1) or thrown (1): a red glow at the screen's edges, gone in a moment. */
  flash(k: number): void {
    if (MOTION.calm) return;
    this.flashK = Math.max(this.flashK, FLASH.peak * k);
  }

  /** A rerun of the race (the highlight). */
  reset(): void {
    this.skids.reset();
    this.flashK = 0;
  }

  /** One frame, after the camera has moved and before the stage draws; `cine` in the highlight's side shot. */
  update(w: World, dt: number, cine = false): void {
    const tier = this.stage.tier;
    this.skids.setTier(tier);
    this.skids.update(w, dt);
    const on = tier > 0;
    this.overlay.mesh.visible = on;
    this.flashK = Math.max(0, this.flashK - (dt * FLASH.peak) / FLASH.fade);
    if (!on) return;
    const p = mine(w);
    const riding = p.state === 'ride' && !p.finished && !cine;
    // the cut to the side camera is a cut: the lines go at once rather than fade
    if (cine) this.speed = 0;
    const goal = riding ? Math.min(1, Math.max(0, (p.speed / Math.max(1, p.top) - FAST[0]) / (FAST[1] - FAST[0]))) : 0;
    this.speed += (goal - this.speed) * Math.min(1, dt * 3);
    // the lines all run on a period of 1, so the clock can wrap there and keep its precision
    this.time = (this.time + dt * (0.5 + 1.8 * this.speed)) % 1;
    // the point the road vanishes into, so the lines bend round with it in a curve and drop on a crest
    const cam = this.stage.camera;
    toWorld(0, 1, p.z + AHEAD, this.v).project(cam);
    const x = Math.max(-VP_MAX, Math.min(VP_MAX, this.v.z < 1 ? this.v.x : 0));
    const y = Math.max(-VP_MAX, Math.min(VP_MAX, this.v.z < 1 ? this.v.y : 0));
    const f = Math.min(1, dt * 6);
    this.vp.set(this.vp.x + (x - this.vp.x) * f, this.vp.y + (y - this.vp.y) * f);
    const lines = MOTION.calm ? 0 : this.speed;
    this.overlay.set(this.vp, this.stage.cssW, this.stage.cssH, this.time, this.speed, lines, LINES[tier], this.flashK);
  }
}

/** The effects for a race about to be built. */
export const make = (stage: Stage): RaceFx => new RaceFx(stage);
