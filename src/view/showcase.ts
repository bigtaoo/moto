// S09: the garage's show stand. While the garage is open the race's road is put away and the player's dummy
// stands on a turntable under the camera, framed into the part of the screen the garage card leaves free
// (left of it on a wide screen, above it on a tall one). What the card changes shows on the stand at once:
// a new ride, paint or hat swaps the model with a hop, and each upgrade has its own small act -- top speed
// coughs smoke out of the exhaust and shakes the ride, steering wags the bars, toughness gets a knock on
// the head. Reads the save; never writes to it. A chunk of its own (loaded with the garage's).
// T10 (§3.3.126): the room is cleared, not just the road: every frame, whatever else is in the scene (the sky
// and its horizon, a race built while the garage is open, its traffic) is put away until the stand closes,
// so the dummy stands alone on the dark ground from whichever screen the garage was opened.

import * as THREE from 'three';
import type { WeaponKind } from '../sim/config';
import type { Save } from '../meta';
import { HATS, BACKS, paintOf } from '../shop';
import { fitted } from '../tune';
import { PLAYER_BASE } from '../sim/config';
import { UPGRADE_STEP, VEHICLES } from '../sim/ladder';
import type { Stage } from './stage';
import type { Env } from './env';
import { RiderView, rbox, TARGET } from './rider';
import { makeHat } from './hats';
import { Exhaust } from './exhaust';
import { wearBack } from './wardrobeModels';
import { Kit, cached, kitMaterial, isShared } from './toon';
import { sfx } from './audio';
import { MOTION } from './motion';

/** The model's centre and the radius kept in frame: a dummy on the longest ride fits, a hat on top included. */
const CENTRE = new THREE.Vector3(0, 1.0, 0);
const FIT_R = 1.35;
/** How much of the free part of the screen (its shorter side) the model spans. */
const FILL = 0.82;
const FOV = 34;
/** Turntable speed, rad/s, and the angle it rests at for a calm player (three-quarters from the front). */
const SPIN = 0.32;
const REST = 0.6;
const LIFT = 0.18;
const PUFFS = 8;

/** What the stand last drew: a change in any of these is what it reacts to. */
interface Look {
  vehicle: number;
  paint: number;
  hat: number;
  back: number;
  carry: WeaponKind | null;
  top: number;
  steer: number;
  hp: number;
  wear: number;
}

const lookOf = (s: Save): Look => ({
  vehicle: s.garage.cur,
  paint: s.paint.cur,
  hat: s.hat.cur,
  back: s.back.cur,
  carry: s.carry,
  top: s.up.top + s.tune.top,
  steer: s.up.steer + s.tune.steer,
  hp: s.up.hp + s.tune.hp,
  wear: s.wear,
});

/** The turntable: a dark drum with a yellow-and-black rim, and the shadow the dummy stands in. */
const tableGeo = () =>
  cached('show-table', () => {
    const k = new Kit(0.04)
      .add(new THREE.CylinderGeometry(1.55, 1.65, LIFT, 40), 0x3b3f48, { at: [0, LIFT / 2, 0] })
      .add(new THREE.CircleGeometry(1.0, 28).rotateX(-Math.PI / 2), 0x23262d, { at: [0, LIFT + 0.004, 0], ink: false });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      k.add(rbox(0.46, 0.06, 0.08, 0.02), i % 2 ? 0x1b1b22 : TARGET, {
        at: [Math.sin(a) * 1.58, LIFT - 0.05, Math.cos(a) * 1.58],
        rot: [0, a + Math.PI / 2, 0],
        ink: false,
      });
    }
    return k.build();
  });

/** The floor the stand is on: a lit disc in the dark room. */
const floorGeo = () =>
  cached('show-floor', () =>
    new Kit(0).add(new THREE.CylinderGeometry(4.2, 4.2, 0.04, 48), 0x5c616c, { at: [0, -0.02, 0], ink: false }).build(),
  );

export class Showcase {
  private readonly group = new THREE.Group();
  private readonly table = new THREE.Group();
  private rider!: RiderView;
  private look: Look;
  private readonly env0: Env;
  private readonly fov0: number;
  private angle = REST;
  private t = 0;
  /** Seconds left in each act, counting down. */
  private hop = 0;
  private shake = 0;
  private wag = 0;
  private readonly puffs: THREE.Mesh[] = [];
  private readonly puffMat = new THREE.MeshBasicMaterial({ color: 0xd8dade, transparent: true, depthWrite: false });
  private puffAt = 0;
  /** §3.3.282: the ride's flame, by the top speed it would race with; it roars while an upgrade shakes the ride. */
  private readonly fire = new Exhaust(1);
  private drag: { x: number; a: number } | null = null;
  private readonly card: HTMLElement | null;
  /** What the stand put away, to be shown again when it closes. */
  private readonly away = new Set<THREE.Object3D>();

  /** `hide`: the race's view, put away while the stand is up; `el`: the garage overlay the card is in. */
  constructor(
    private readonly stage: Stage,
    private readonly hide: THREE.Object3D,
    private readonly save: Save,
    private readonly el: HTMLElement,
  ) {
    this.env0 = stage.envNow;
    this.fov0 = stage.camera.fov;
    this.card = el.querySelector('.card');
    // indoors: no snow or gulls (weather.ts)
    stage.setEnv({ ...this.env0, sky: 0x2c303b, fogNear: 40, fogFar: 90, weather: null });
    hide.visible = false;
    el.classList.add('showcase');
    this.look = lookOf(save);
    this.group.add(new THREE.Mesh(floorGeo(), kitMaterial()), this.table);
    this.table.add(new THREE.Mesh(tableGeo(), kitMaterial()));
    const ball = new THREE.SphereGeometry(0.12, 8, 6);
    for (let i = 0; i < PUFFS; i++) {
      const p = new THREE.Mesh(ball, this.puffMat);
      p.visible = false;
      p.userData.t = 1;
      this.puffs.push(p);
      this.table.add(p);
    }
    this.table.add(this.fire.mesh);
    this.build();
    stage.scene.add(this.group);
    this.clear();
    el.addEventListener('pointerdown', this.onDown);
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerup', this.onUp);
    addEventListener('pointercancel', this.onUp);
    stage.renderer.compile(stage.scene, stage.camera);
  }

  /** The dummy as the save has it now. */
  private build(): void {
    if (this.rider) {
      this.rider.root.removeFromParent();
      this.free(this.rider.root);
    }
    const s = this.save;
    const paint = paintOf(s);
    this.rider = new RiderView(paint.body, paint.ride, s.garage.cur, paint.mark);
    this.rider.dress(makeHat(HATS[s.hat.cur]));
    wearBack(this.rider, BACKS[s.back.cur]);
    this.rider.setWeapon(s.carry);
    this.rider.root.position.y = LIFT;
    this.table.add(this.rider.root);
  }

  /** What changed in the save since the last frame, and the act that goes with it. */
  private react(): void {
    const now = lookOf(this.save);
    const was = this.look;
    this.look = now;
    const calm = MOTION.calm;
    if (now.vehicle !== was.vehicle || now.paint !== was.paint || now.hat !== was.hat || now.back !== was.back) {
      this.build();
      if (!calm) this.hop = 0.5;
      sfx.boing();
    } else if (now.carry !== was.carry) {
      this.rider.setWeapon(now.carry);
      if (now.carry) this.rider.swing(1);
    }
    this.rider.setWeapon(now.carry); // G17: a stand-in, once its model is here
    if (now.top > was.top) {
      if (!calm) {
        this.shake = 0.7;
        this.puffAt = 0.75; // no smoke for a calm player either (§3.3.120)
      }
      sfx.whoosh();
    }
    if (now.steer > was.steer && !calm) this.wag = 0.9;
    if (now.hp > was.hp) {
      this.rider.hit(this.angle % (Math.PI * 2) < Math.PI ? 1 : -1);
      sfx.thunk(false);
    }
    if (now.wear < was.wear && !calm) this.hop = 0.5;
  }

  frame(dt: number): void {
    this.react();
    this.t += dt;
    if (!this.drag && !MOTION.calm) this.angle += SPIN * dt;
    const r = this.rider.root;
    // the acts: a hop with a squash on landing, a shudder, a wag of the bars from side to side
    this.hop = Math.max(0, this.hop - dt);
    this.shake = Math.max(0, this.shake - dt);
    this.wag = Math.max(0, this.wag - dt);
    const h = this.hop / 0.5;
    r.position.y = LIFT + (h > 0 ? 4 * 0.55 * h * (1 - h) : 0);
    r.rotation.y = h > 0 ? Math.sin((1 - h) * Math.PI) * 0.5 : 0;
    const k = this.shake / 0.7;
    r.position.x = k > 0 ? Math.sin(this.t * 70) * 0.035 * k : 0;
    r.position.z = k > 0 ? Math.cos(this.t * 53) * 0.03 * k : 0;
    const wag = this.wag > 0 ? Math.sin((0.9 - this.wag) * 15) * (this.wag / 0.9) : 0;
    r.rotation.y += wag * 0.3;
    this.rider.update(dt, 0, wag * 4);
    this.exhaust(dt);
    const top = PLAYER_BASE.top + VEHICLES[this.save.garage.cur].top + fitted(this.save, false).top * UPGRADE_STEP.top;
    this.fire.begin(dt);
    this.fire.add(this.rider, top, top * (0.6 + 0.6 * k), 0);
    this.fire.end();
    this.table.rotation.y = this.angle;
    this.frameCamera();
    this.clear();
    this.stage.render();
  }

  /** Everything in the scene but the lights and the stand, out of sight (T10). */
  private clear(): void {
    for (const o of this.stage.scene.children) {
      if (o === this.group || !o.visible || (o as THREE.Light).isLight) continue;
      o.visible = false;
      this.away.add(o);
    }
  }

  /** Smoke out of the back of the ride while `puffAt` lasts, each puff swelling and thinning as it drifts. */
  private exhaust(dt: number): void {
    if (this.puffAt > 0) {
      this.puffAt -= dt;
      const free = this.puffs.find((p) => p.userData.t >= 1);
      if (free && Math.floor(this.puffAt * 14) !== Math.floor((this.puffAt + dt) * 14)) {
        free.userData.t = 0;
        free.position.set(0.12, LIFT + 0.35, -0.95);
        free.visible = true;
      }
    }
    let any = 0;
    for (const p of this.puffs) {
      if (p.userData.t >= 1) continue;
      p.userData.t = Math.min(1, p.userData.t + dt / 0.9);
      const t = p.userData.t as number;
      p.position.z -= dt * 1.6;
      p.position.y += dt * 0.5;
      p.scale.setScalar(0.6 + t * 2.2);
      p.visible = t < 1;
      any = Math.max(any, 1 - t);
    }
    this.puffMat.opacity = 0.75 * any;
  }

  /**
   * The camera three-quarters on, looking at the model, with the lens shifted (`setViewOffset`) so the
   * model sits in the middle of what the card leaves free -- left of it on a wide screen, above it on a tall
   * one -- and sized to that space, not the whole screen.
   */
  private frameCamera(): void {
    const { camera, cssW: W, cssH: H } = this.stage;
    const x0 = 0;
    let x1 = W;
    let y1 = H;
    const c = this.card?.getBoundingClientRect();
    if (c && c.width > 0) {
      if (W > H && c.left > W * 0.3) x1 = c.left;
      else if (c.top > H * 0.25) y1 = c.top;
    }
    if (x1 - x0 < 120) x1 = W;
    const fw = x1 - x0;
    const fh = y1;
    const cx = (x0 + x1) / 2;
    const cy = fh / 2;
    if (camera.fov !== FOV) camera.fov = FOV;
    const f = H / 2 / Math.tan(((FOV / 2) * Math.PI) / 180);
    const d = (FIT_R * f) / ((Math.min(fw, fh) / 2) * FILL);
    camera.position.set(0, CENTRE.y + d * 0.28, d);
    camera.lookAt(CENTRE);
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (e.target !== this.el) return;
    this.drag = { x: e.clientX, a: this.angle };
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (this.drag) this.angle = this.drag.a + ((e.clientX - this.drag.x) / Math.max(1, this.stage.cssW)) * 6;
  };

  private readonly onUp = (): void => {
    this.drag = null;
  };

  /** Frees what is the stand's own (after the next frame) and gives the scene back to the race. */
  close(): void {
    removeEventListener('pointermove', this.onMove);
    removeEventListener('pointerup', this.onUp);
    removeEventListener('pointercancel', this.onUp);
    this.el.removeEventListener('pointerdown', this.onDown);
    this.el.classList.remove('showcase');
    this.free(this.group);
    this.group.removeFromParent();
    for (const o of this.away) o.visible = true;
    this.away.clear();
    this.hide.visible = true;
    this.stage.setEnv(this.env0);
    const cam = this.stage.camera;
    cam.clearViewOffset();
    cam.fov = this.fov0;
    cam.updateProjectionMatrix();
  }

  private free(root: THREE.Object3D): void {
    const bin = new Set<{ dispose(): void }>();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (!isShared(m.geometry)) bin.add(m.geometry);
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) if (!isShared(mt)) bin.add(mt);
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) bin.add((o as THREE.SkinnedMesh).skeleton);
    });
    this.stage.retire(bin);
  }
}
