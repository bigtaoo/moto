// The renderer and one race's 3D objects. Reads the World; never writes to it.

import * as THREE from 'three';
import type { World } from '../sim/world';
import { CAR, CHARGE, DOWN, TICK_HZ } from '../sim/config';
import { NEW_RIDES } from '../sim/rides';
import { SEASON_RIDES, VEHICLES, rung } from '../sim/ladder';
import { Track } from './track';
import { place, rampLift, RAMP_LOOK } from './road';
import { raceEnv } from './daytime';
import type { NightGlow } from './nightGlow';
import { RiderView } from './rider';
import type { Hat, Paint } from '../shop';
import { makeHat } from './hats';
import { HazardView } from './hazards';
import { Ragdoll } from './ragdoll';
import { standTicks } from '../sim/down';
import { Traffic, PatrolView, Pickups, Shadows, foeMark } from './props';
import { ACCESS } from './access';
import { Fx } from './fx';
import { isShared } from './toon';
import type { Stage } from './stage';
import { Sight } from './sight';
import { RaceCamera } from './raceCamera';
import { scenery } from './sceneryLoad';
import { screenFx } from './screenFxLoad';
import { rivals } from './rivalsLoad';
import { ridePack } from './ridePack';
import type { SimEvent } from '../sim/types';
import { BOSS_MOVE, HAZARD } from '../sim/fun';
import type { RaceFx } from './screenFx';
import type { Box } from './sight';
import { me, mine } from './me';

/** §3.3.144: another person's look in an online race, by rider id. */
export interface Worn {
  paint: Paint;
  hat: Hat;
  back: string;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** The longest boot waits on shader warm-up; anything still compiling finishes in the background. */
const PREWARM_MAX = 4000;

/**
 * What a rival is drawn riding (looks only: the sim gives rivals their pace from the stage). Scooters in
 * the first season; after that a spread of whatever rides the ladder and the licence have opened by now.
 */
function rivalRide(w: World, id: number, thug: boolean, cls: number): number {
  if (thug || (w.div.tier === 0 && !cls)) return 0;
  const at = rung(w.divIndex, w.div.tier);
  const open = VEHICLES.filter((v) => v.rung <= at).length;
  // G17: a licence class' rivals have its rides too, and those of the classes under it
  const all = open + NEW_RIDES.filter((v) => (v.cls ?? 9) <= cls).length;
  const pick = (id * (all === 7 ? 1 : 7) + w.divIndex + w.div.tier) % all; // coprime with the count: a mixed field
  return pick < open ? pick : SEASON_RIDES + pick - open;
}

export class RaceView {
  readonly group = new THREE.Group();
  readonly riders: RiderView[];
  readonly ragdolls: Ragdoll[];
  readonly fx = new Fx();
  /** §3.3.110's boss moves and new weapons on the road (lazy: ./gear), null until that chunk is here. */
  readonly gear: import('./gear').GearFx | null;
  /** G17: what the licence classes' rides do on the road (lazy: ./ridePack), once one of them is drawn. */
  private rideFx: import('./rideFx').RideFx | null = null;
  private readonly track: Track;
  private readonly traffic: Traffic;
  private readonly patrol = new PatrolView();
  private readonly pickups = new Pickups();
  private readonly shadows = new Shadows();
  /** Night's lamps (nightGlow.ts), null by day and until their chunk (roadLate.ts) is here. */
  private readonly glow: NightGlow | null;
  /** The landmarks (scenery chunk), whose moving parts are posed each frame; null until that chunk is here. */
  private readonly marks: {
    animate(dt: number, cam: THREE.Camera): void;
  } | null;
  /** Christmas (§3.3.174, scenery chunk): the hats that fly off and the barrier lights; null out of season. */
  private readonly xmas: import('./xmas').Xmas | null;
  private readonly hazards: HazardView;
  /** The puddles of a rainy race (G18a, a chunk of its own); null in the dry. */
  private readonly water: import('./zones/wet').Water | null;
  /** The lights and horns of cars coming the wrong way (G18b, a chunk of its own). */
  private readonly against: import('./zones/wrong').WrongLook | null;
  /** Each rider's bowling slide already applied to its ragdoll. */
  private readonly slid: number[] = [];
  private readonly cam: RaceCamera;
  private readonly v2 = new THREE.Vector3();
  /** The highlight's side camera: which side of the player it stands on (0: the race camera). */
  cine = 0;
  /** The show purse's entrance rental (S13): the player's dummy plays to the crowd through the countdown. */
  entrance = false;
  /** A new player's first race: the opener is the short one (T10). */
  rookie = false;
  private opened = false;
  /** T16: a multiplayer race's guess at the local bike's x ahead of the picture (src/net/predict.ts). */
  predict: ((x: number) => number) | null = null;
  /** Drawn lateral position and speed per rider: a short spring over the sim's x, so contact can't shake. */
  private drawX: number[] = [];
  private drawVx: number[] = [];
  /** What the rivals are allowed to hide, and how far each is thinned for it (sight.ts). */
  private readonly sight: Sight;
  /** Speed lines, the vignette, the hit flash and the wheel marks (S10): a chunk of their own, null until it lands. */
  private readonly sfx: RaceFx | null;
  /**
   * The player's own dummy as a box on the screen (CSS px, `ok` false while it is off it). Two things
   * have to keep off it: a rival's body, which sight.ts sees to, and a rival's name tag, which hudtags.ts
   * reads this for.
   */
  get pbox(): Box {
    return this.sight.pbox;
  }

  /**
   * `paint`, `hat`, `back`: the player's paint job, hat and back item (looks only: the sim keeps the stock
   * colours). `slot`: the race's place in its cup, which picks the time of day (daytime.ts); -1 outside a cup.
   * `others`: in an online race, what the other people ride in, by rider id (§3.3.144).
   */
  constructor(
    private readonly stage: Stage,
    public w: World,
    seed: number,
    paint?: Paint,
    hat: Hat = 'none',
    back = 'none',
    slot = -1,
    others: ReadonlyMap<number, Worn> = new Map(),
    /** The race's licence class, whose rivals ride its rides (G17). */
    cls = 0,
  ) {
    this.cam = new RaceCamera(stage);
    const env = raceEnv(w.div.env, slot, seed, w.rain, w.night);
    stage.setEnv(env);
    this.shadows.light(env.light ?? [0, 1, 0], env.time === 'night');
    this.sight = new Sight(stage, (i, h, out) => this.projectRider(i, h, out));
    // the course's bends and hills, as the sim rides them (S17 pushes riders out by the full bend). Reduced
    // motion used to draw them half as strong (3.3.99), which put the road and the push out of step; since
    // §3.3.120 it calms the camera instead (raceCamera.ts: no roll or shake, half the lean into a bend).
    // The landmarks (S07) are laid out first, so no tree grows inside one, and built once the Track is in use.
    const marks = scenery()?.landmarks(w.div.env, env, seed, w.length, w.road, stage.tier) ?? null;
    // what a licence class's own road and its rain bring (G18a), if their chunks are here
    const pack = scenery()?.roads?.pack(w.div.env);
    const wet = w.rain ? scenery()?.roads?.wet() : null;
    this.traffic = new Traffic(pack);
    this.track = new Track(w.length, seed, env, w.road, w.bend, true, marks?.keepOut);
    if (marks) this.group.add(marks.build());
    this.marks = marks;
    const late = scenery()?.late ?? null;
    this.glow = env.time === 'night' && late ? new late.NightGlow(w.length, w.road, marks?.keepOut) : null;
    if (this.glow) this.group.add(this.glow.group);
    const my = me();
    this.riders = w.riders.map((r, i) => {
      const own = i === my ? paint : others.get(i)?.paint;
      return own
        ? new RiderView(own.body, own.ride, w.vehicle, own.mark)
        : new RiderView(r.body, r.ride, r.isPlayer || r.ally ? w.vehicle : rivalRide(w, i, r.thug, cls));
    });
    this.ragdolls = this.riders.map((rv) => {
      const rd = new Ragdoll(rv.body, rv.ride, rv.mat, rv.mark);
      rd.onImpact = (x, z, v) => this.fx.puff(x, z, v, Math.random);
      return rd;
    });
    // hats: the player's own, the boss' crown (and a bigger boss), every head huge in the big-heads week
    const head = w.mutator === 'bigheads' ? 1.8 : 1;
    w.riders.forEach((r, i) => {
      let kind = r.boss ? 'crown' : i === my ? hat : (others.get(i)?.hat ?? 'none');
      if (kind === 'none' && scenery()?.santa(i, !r.thug && i !== my && !others.has(i))) kind = 'santa';
      // S11: with colour-blind shapes on, every rider but the player carries a mark
      const dress = () => (ACCESS.cb && i !== my && !r.ally ? foeMark(makeHat(kind)) : makeHat(kind));
      this.riders[i].dress(dress(), head);
      this.ragdolls[i].dress(dress(), head);
      if (r.boss) this.riders[i].root.scale.setScalar(1.22);
    });
    // what each rival wears (§3.3.108), once its chunk is here; a thug wears its own
    const looks = rivals()?.looks;
    rivals()?.ward.wearBack(this.riders[my], back);
    for (const [i, o] of others) if (this.riders[i]) rivals()?.ward.wearBack(this.riders[i], o.back);
    if (looks)
      for (let i = 1; i <= 7 && i < w.riders.length; i++)
        if (!w.riders[i].thug && i !== my && !others.has(i))
          looks.dressRival(this.riders[i], this.ragdolls[i], i, w.riders[i].boss, head);
    this.hazards = new HazardView(w, pack?.hazard, !!wet, late);
    this.water = wet ? new wet.Water(env, w) : null;
    if (this.water) this.group.add(this.water.group);
    const wrong = w.wrong ? scenery()?.roads?.wrong() : null;
    this.against = wrong ? new wrong.WrongLook() : null;
    if (this.against) this.group.add(this.against.group);
    const gear = rivals()?.gear;
    this.gear = gear
      ? new gear.GearFx(w, this.riders, {
          M: BOSS_MOVE,
          iceLen: HAZARD.ice.len,
          rags: this.ragdolls,
          fx: this.fx,
        })
      : null;
    if (this.gear) this.group.add(this.gear.group);
    this.xmas = scenery()?.xmasRace(w.road, w.length, this.ragdolls) ?? null;
    if (this.xmas) this.group.add(this.xmas.group);
    this.group.add(
      this.hazards.group,
      this.track.group,
      this.traffic.group,
      this.patrol.root,
      this.pickups.group,
      this.shadows.mesh,
      this.fx.mesh,
      this.fx.pows,
    );
    for (const rv of this.riders) this.group.add(rv.root);
    for (const rd of this.ragdolls) this.group.add(rd.group);
    this.sfx = screenFx()?.make(stage) ?? null;
    if (this.sfx) this.group.add(this.sfx.group);
    stage.scene.add(this.group);
    // After the first race's warm-up every program exists, so this is only cache lookups; it catches the odd
    // one a new stage brings (road works, signs) at the start rather than mid-race.
    if (stage.warmed) stage.renderer.compile(stage.scene, stage.camera);
  }

  /**
   * Compiles every shader program the race can use and uploads its textures, before boot reports the game
   * ready, so the first crash, pow or pickup doesn't stall on a compile (seconds on weak ANGLE machines).
   * three's compile walks hidden objects too, so the pooled and hidden ones (pows, sparks, ragdolls, trails,
   * the buggy, a pickup ring) are covered without showing them; nothing is moved and the sim isn't touched.
   * compileAsync lets the driver compile in parallel (KHR_parallel_shader_compile) while the page stays live.
   * Bounded by PREWARM_MAX: past that, boot goes on and the rest compiles in the background.
   */
  async prewarm(): Promise<void> {
    const r = this.stage.renderer;
    const { scene, camera } = this.stage;
    const seen = new Set<THREE.Texture>();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
        for (const v of Object.values(mt)) if ((v as THREE.Texture | null)?.isTexture) seen.add(v as THREE.Texture);
      }
    });
    for (const t of seen) r.initTexture(t);
    try {
      if (!r.compileAsync) r.compile(scene, camera);
      else await Promise.race([r.compileAsync(scene, camera), new Promise((ok) => setTimeout(ok, PREWARM_MAX))]);
    } catch {
      // not fatal: whatever didn't compile here compiles when first drawn
    }
    this.stage.warmed = true;
  }

  /**
   * Hands this race's own GPU objects to the stage to free (after the next frame, see Stage.retire): its
   * geometries and materials except the shared ones kept across races, every instanced mesh's instance
   * buffers, and the track's textures.
   */
  dispose(): void {
    this.cam.shots.reset();
    this.gear?.dispose();
    const bin = new Set<{ dispose(): void }>();
    this.track.collect(bin);
    for (const m of this.hazards.materials) bin.add(m);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (!isShared(m.geometry)) bin.add(m.geometry);
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) if (!isShared(mt)) bin.add(mt);
      if ((o as THREE.InstancedMesh).isInstancedMesh) bin.add(o as THREE.InstancedMesh);
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) bin.add((o as THREE.SkinnedMesh).skeleton); // its bone texture
    });
    this.group.removeFromParent();
    this.stage.retire(bin);
  }

  /** One of the sim's events, for the effects that come with a lazy chunk. */
  note(e: SimEvent): void {
    this.gear?.note(e);
    this.rideFx?.note(e);
  }

  /**
   * Draw another run of the same race (the same seed and options, so the same road, hazards and riders): the
   * highlight's re-simulation, and back. What was drawn of the old one (springs, ragdolls) starts over.
   */
  rebind(w: World): void {
    this.w = w;
    this.drawX = [];
    this.drawVx = [];
    this.slid.length = 0;
    this.cam.reset();
    this.sfx?.reset();
    this.gear?.reset(w);
    this.rideFx?.reset(w);
    w.riders.forEach((r, i) => {
      const down = r.state === 'down';
      this.riders[i].setDown(down);
      this.ragdolls[i].hide();
      if (down) this.ragdolls[i].throw(r.bikeX, r.bikeZ, 0, 0, Math.random, 0.5);
    });
  }

  scatterCones(x: number, z: number): void {
    this.track.scatterCones(x, z, Math.random);
  }

  /** How high rider i is drawn: up a ramp's slope, or along the arc of a jump. */
  private lift(i: number, x: number, z: number, alpha: number): number {
    const r = this.w.riders[i];
    if (r.state !== 'ride') return 0;
    if (r.airT > 0 && r.airMax > 0) {
      const k = Math.min(1, Math.max(0, 1 - (r.airT - alpha) / r.airMax));
      const lip = this.lipH(i);
      return lip * (1 - k) + Math.min(2.4, 0.075 * r.airMax) * 4 * k * (1 - k);
    }
    return rampLift(this.w.road.ramps, x, z);
  }

  /** The lip height of the ramp rider i took off from (the last ramp behind it). */
  private lipH(i: number): number {
    const r = this.w.riders[i];
    let best: { trail: boolean; z: number } | null = null;
    for (const m of this.w.road.ramps) if (m.z <= r.z && (!best || m.z > best.z)) best = m;
    return best ? (best.trail ? RAMP_LOOK.trailH : RAMP_LOOK.roadH) : 0;
  }

  shake(amount: number): void {
    this.cam.shake(amount);
  }

  /** The player was hit (`k` below 1) or thrown (1): the screen's edges flash (S10). */
  flash(k: number): void {
    this.sfx?.flash(k);
  }

  /** Screen position (CSS px) of a sim point, or null when behind the camera. */
  project(x: number, y: number, z: number, out: { x: number; y: number }): boolean {
    return this.cam.project(x, y, z, out);
  }

  /** Screen position (CSS px) of a point h metres above rider i as drawn this frame (interpolated). */
  projectRider(i: number, h: number, out: { x: number; y: number }): boolean {
    return this.cam.projectAbove(this.riders[i].root.position, h, out);
  }

  /** Screen px the player slides sideways for one metre across the road (raceCamera.ts). */
  steerPxPerMetre(): number {
    return this.cam.steerPxPerMetre();
  }

  update(dt: number, alpha: number): void {
    const w = this.w;
    const my = me();
    const p = mine(w);
    const pz = lerp(p.pz, p.z, alpha);
    // What covers what, measured once before anything is placed; the box it keeps clear is the player's,
    // which the loop below fills in as soon as they are drawn.
    this.sight.begin(w, my, this.drawX, this.drawX[my] ?? lerp(p.px, p.x, alpha), pz, alpha, this.cam.back);
    this.shadows.begin();
    this.glow?.begin();
    // the local rider first (T16: rider 0 in single player), then the rest in order
    for (let k = 0; k < w.riders.length; k++) {
      const i = k === 0 ? my : k <= my ? k - 1 : k;
      const r = w.riders[i];
      const rv = this.riders[i];
      if (r.state === 'away') {
        // Off the road (a thug waiting to be sent in): hidden, and its drawn x starts fresh when it returns.
        rv.root.matrixWorldAutoUpdate = rv.root.visible = false;
        this.drawX[i] = undefined as unknown as number;
        this.ragdolls[i].update(dt);
        continue;
      }
      // down, the model is just the scooter lying where it slid to; the body is the ragdoll
      const down = r.state === 'down';
      let tx = down ? lerp(r.bikePX, r.bikeX, alpha) : lerp(r.px, r.x, alpha);
      if (i === my && !down && this.predict) tx = this.predict(tx);
      const x = this.smoothX(i, tx, dt);
      const z = down ? lerp(r.bikePZ, r.bikeZ, alpha) : lerp(r.pz, r.z, alpha);
      place(rv.root, x, down ? 0 : this.lift(i, x, z, alpha), z, rv.yaw);
      rv.setWeapon(r.weapon);
      rv.charge = r.isPlayer ? Math.max(0, Math.min(1, (r.charge - 6) / (CHARGE.full - 6))) : 0;
      rv.cheer = r.isPlayer && this.entrance && w.countdown > 0;
      rv.update(dt, r.speed, this.drawVx[i], r.rubT > 0 ? r.rubSide : 0);
      // Blink while invulnerable after getting back up; while hidden its bones leave the matrix walk too.
      rv.root.matrixWorldAutoUpdate = rv.root.visible = r.invT <= 0 || Math.floor(r.invT / 3) % 2 === 0;
      // The player's box first, so every rival after it can be measured against the thing it must not hide.
      if (i === my) this.sight.player(my);
      rv.ghost(i === my ? 0 : this.sight.hide(i, x, z, pz, this.drawX[my]));
      if (r.state === 'ride') {
        this.shadows.add(x, z, 0.5, 0.75);
        if (rv.root.visible) this.glow?.rider(x, z, rv.yaw);
      } else this.shadows.add(x, z, 0.6, 0.6);
      const rd = this.ragdolls[i];
      // the player leaning the tumbling body (bowling): the ragdoll moves with the sim's slide
      if (down) rd.nudge(r.slide - (this.slid[i] ?? 0));
      this.slid[i] = down ? r.slide : 0;
      // The body sprawls wherever the physics throws it, but it has to get up and ride on from where it
      // stops, so it is held to the road the sim would have allowed it there (ragdoll.ts adds the spill).
      if (rd.active) {
        rd.centre(this.v2);
        const [lo, hi] = w.road.bounds(this.v2.x, this.v2.z);
        rd.band(lo, hi);
      }
      const stand = standTicks();
      if (down && r.runT > 0 && r.runT <= stand) {
        // getting up (the sim keeps it where it lay): the time since, between ticks
        rd.getUp(Math.max(0, r.runT - 2 + alpha) / TICK_HZ, r.bikeX, r.bikeZ, dt);
      } else if (down && r.runT > 0) {
        // up and running back to the scooter
        const pace = DOWN.run * Math.min(1, (r.runT - stand) / (DOWN.runUp * TICK_HZ));
        rd.run(lerp(r.px, r.x, alpha), lerp(r.pz, r.z, alpha), r.bikeX, r.bikeZ, pace, DOWN.reach, dt);
      } else rd.update(dt);
      if (rd.active) {
        rd.centre(this.v2);
        this.shadows.add(this.v2.x, this.v2.z, 0.6, 0.6);
      }
    }
    for (const c of w.cars) {
      const cz = lerp(c.pz, c.z, alpha);
      this.shadows.add(c.x, cz, CAR.halfW * 1.25, CAR.halfL * 1.1);
      this.glow?.car(c.x, cz, c.speed < 0);
    }
    if (w.patrol.active)
      this.shadows.add(lerp(w.patrol.px, w.patrol.x, alpha), lerp(w.patrol.pz, w.patrol.z, alpha), 1.2, 1.9);
    this.shadows.end();
    this.glow?.end();
    this.traffic.update(w, alpha);
    this.patrol.update(w, alpha, dt);
    this.pickups.update(w, dt);
    this.hazards.update(w, dt, alpha);
    this.water?.update(w, dt, this.fx);
    this.against?.update(w, dt, alpha);
    this.gear?.update(dt, alpha);
    if (!this.rideFx && w.vehicle >= SEASON_RIDES) {
      this.rideFx = ridePack()?.rideFx(w, this.fx) ?? null;
      if (this.rideFx) this.group.add(this.rideFx.group);
    }
    this.rideFx?.update(dt);
    this.xmas?.update(dt);
    this.fx.scale = this.stage.fxScale;
    this.fx.update(dt, this.stage.camera);
    this.updateCamera(dt, alpha);
    this.marks?.animate(dt, this.stage.camera);
    this.sfx?.update(w, dt, this.cine !== 0);
    this.stage.render(dt);
  }

  /**
   * Critically damped follow of the sim's lateral position (about 50 ms behind). Fast enough to feel
   * direct, but tick-to-tick back-and-forth from riders shoving each other is filtered out of what's drawn.
   */
  private smoothX(i: number, target: number, dt: number): number {
    let x = this.drawX[i];
    let v = this.drawVx[i] ?? 0;
    if (x === undefined || Math.abs(target - x) > 3 || dt <= 0) {
      if (x === undefined || Math.abs(target - x) > 3) {
        x = target;
        v = 0;
      }
    } else {
      const w = 40; // 1/s
      const h = Math.min(dt, 0.05);
      const k = 1 + w * h;
      // implicit Euler of x'' = w^2 (target - x) - 2 w x'
      v = (v + h * w * w * (target - x)) / (k * k);
      x += v * h;
    }
    this.drawX[i] = x;
    this.drawVx[i] = v;
    return x;
  }

  /** The point the camera follows: the player, or their dummy for as long as it is sliding down the road. */
  private updateCamera(dt: number, alpha: number): void {
    const p = mine(this.w);
    let fx = this.drawX[me()] ?? lerp(p.px, p.x, alpha);
    let fz = lerp(p.pz, p.z, alpha);
    const rd = this.ragdolls[me()];
    if (p.state === 'down' && rd.active) {
      rd.centre(this.v2);
      fx = this.v2.x;
      fz = Math.max(fz, this.v2.z - 2);
    }
    // T10: the countdown's first tick drops the camera in from above (not in the highlight's re-run)
    if (!this.opened && this.w.tick > 0) {
      this.opened = true;
      if (this.w.countdown > 0 && this.cine === 0) this.cam.shots.open(this.rookie);
    }
    this.cam.follow(fx, fz, p.speed, dt, this.cine);
  }

  /** T10: the player crossed the line; the camera waits at the roadside on the open side of them. */
  finishShot(): void {
    const p = mine(this.w);
    if (this.cine === 0) this.cam.shots.finish(p.x > 0 ? -1 : 1, p.z, p.speed);
  }

  /** T10: the player was knocked flying, `power` 0..1: the camera backs off for a moment. */
  knocked(power: number): void {
    if (this.cine === 0) this.cam.shots.knock(power);
  }
}
