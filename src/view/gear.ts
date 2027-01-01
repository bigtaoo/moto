// What §3.3.110 adds to a race, lazy with the rivals' chunk (src/view/rivalsLoad.ts): the four new weapons'
// models, a boss' cones on the road and its ice, the strip of road its wind-up threatens, a thrown cone in
// flight, the foam at the edges of the view while the player is sprayed blind, and the rubber chicken's
// squeak. All code-built, vertex-coloured (toon.ts Kit). Nothing here is ever drawn on the player or in the
// middle of the view: the wind-up is on the road behind the boss, the foam is at the screen's edges.

import * as THREE from 'three';
import type { World } from '../sim/world';
import type { BossMove, SimEvent } from '../sim/types';
import type { WeaponKind } from '../sim/config';
import type { NewArm } from '../sim/arms';
import { GEAR, NEW_KINDS } from '../sim/config';
import type { ArmFx, Stage } from './armFx';
import { armPack, armsHere, whenArms } from './armPack';
import type { BOSS_MOVE } from '../sim/fun';

/** The boss' table and the ice patch's length, handed in by scene.ts: an import of src/sim/fun from this lazy
 * chunk made the bundler pull fun.ts and ladder.ts out of the main chunk into preloaded chunks of their own,
 * +1.8 kB on the first screen (§3.3.110). */
export type Tables = { M: typeof BOSS_MOVE; iceLen: number } & Stage;
import { place } from './road';
import { rbox, ball } from './rider';
import { Kit, cached, kitMaterial } from './toon';
import { sfx, bed } from './audio';
import { gearText } from './talk';
import { mine } from './me';
import { Exhaust } from './exhaust';

const UP: [number, number, number] = [0, 0, 0];
const ALONG: [number, number, number] = [Math.PI / 2, 0, 0];

/** The call-out for one of the new weapons: [stole it, a rival took it, picked it up] (src/view/react.ts). */
export function line(k: WeaponKind, i: 0 | 1 | 2, name: string): string {
  const g = gearText();
  return !g || k === 'pan' || k === 'bat' || k === 'oil'
    ? ''
    : i === 1
      ? g.took.replace('{name}', name)
      : g.weapon[k][1];
}

/** Adds the model of a weapon this chunk owns to `k`, held at the origin and pointing +z; false: not one of them. */
export function kit(kind: WeaponKind, k: Kit): boolean {
  if (kind === 'noodle') {
    // a pool noodle: long, bendy-looking, loud green, a hollow end
    k.add(new THREE.CylinderGeometry(0.075, 0.075, 1.5, 10), 0x3ad08a, { at: [0, 0, 0.72], rot: ALONG });
    for (const z of [0.3, 0.75, 1.2])
      k.add(new THREE.TorusGeometry(0.076, 0.012, 4, 12), 0x2aa070, { at: [0, 0, z], ink: false });
    k.add(new THREE.CircleGeometry(0.03, 8), 0x1d6a48, { at: [0, 0, 1.471], ink: false });
  } else if (kind === 'chicken') {
    // a rubber chicken held by the feet, head out front
    k.add(ball(0.13, 10), 0xf2d23a, { at: [0, 0, 0.36], scale: [0.8, 0.85, 1.4] })
      .add(new THREE.CylinderGeometry(0.035, 0.045, 0.22, 8), 0xf2d23a, { at: [0, 0.03, 0.6], rot: ALONG })
      .add(ball(0.07, 8), 0xf2d23a, { at: [0, 0.05, 0.72] })
      .add(rbox(0.02, 0.07, 0.08), 0xd8322a, { at: [0, 0.13, 0.72], ink: false })
      .add(new THREE.ConeGeometry(0.03, 0.08, 6), 0xf08a22, { at: [0, 0.04, 0.8], rot: ALONG, ink: false })
      .add(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 5), 0xf08a22, { at: [0.03, 0, 0.12], rot: ALONG })
      .add(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 5), 0xf08a22, { at: [-0.03, 0, 0.12], rot: ALONG });
  } else if (kind === 'cone') {
    coneParts(k, 1, [0, 0.05, 0.26], [Math.PI / 2 + 0.3, 0, 0]);
  } else if (kind === 'foam') {
    // a red extinguisher, nozzle forward
    k.add(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 12), 0xd23028, { at: [0, -0.05, 0.2] })
      .add(ball(0.1, 10), 0xd23028, { at: [0, 0.16, 0.2], scale: [1, 0.5, 1] })
      .add(rbox(0.04, 0.06, 0.16), 0x2a2a30, { at: [0, 0.24, 0.2] })
      .add(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 6), 0x2a2a30, { at: [0, 0.22, 0.38], rot: ALONG })
      .add(new THREE.ConeGeometry(0.05, 0.1, 8), 0x2a2a30, { at: [0, 0.22, 0.56], rot: ALONG })
      .add(new THREE.CylinderGeometry(0.102, 0.102, 0.06, 12), 0xf0f0f0, { at: [0, 0, 0.2], ink: false });
  } else {
    // G17: in a chunk of their own
    const p = NEW_KINDS.includes(kind as NewArm) ? armPack() : null;
    p?.kit(kind as NewArm, k);
    return !!p;
  }
  return true;
}

export { whenArms };

/** Whether `kind` can be drawn now; asking for one that cannot sends for it (G17). */
export const has = (kind: WeaponKind): boolean => !NEW_KINDS.includes(kind as NewArm) || !!armPack();

/** A traffic cone standing up: orange, a white band, a dark square foot. */
function coneParts(k: Kit, s: number, at: [number, number, number], rot = UP): void {
  const p = (y: number): [number, number, number] => [at[0], at[1] + y * s, at[2]];
  k.add(new THREE.ConeGeometry(0.2 * s, 0.55 * s, 12), 0xf07020, { at: p(0.3), rot })
    .add(new THREE.CylinderGeometry(0.105 * s, 0.135 * s, 0.09 * s, 12), 0xf4f4f0, { at: p(0.28), rot, ink: false })
    .add(rbox(0.46 * s, 0.05 * s, 0.46 * s), 0x2a2a30, { at: p(0.025), rot });
}

const roadCone = () =>
  cached('gear:cone', () => {
    const k = new Kit(0.025);
    coneParts(k, 1.5, [0, 0, 0]);
    return k.build();
  });

/** What a boss holds up while it winds up: the move's own thing. */
function propGeo(move: BossMove): THREE.BufferGeometry {
  return cached(`gear:prop:${move}`, () => {
    const k = new Kit(0.03);
    if (move === 'cones') coneParts(k, 1.2, [0, 0, 0]);
    else if (move === 'oil')
      k.add(new THREE.CylinderGeometry(0.26, 0.26, 0.6, 12), 0x3f8a3a, { at: [0, 0.3, 0] }).add(
        new THREE.CylinderGeometry(0.27, 0.27, 0.08, 12),
        0xd8c23a,
        { at: [0, 0.4, 0], ink: false },
      );
    else if (move === 'buggy')
      k.add(rbox(0.3, 0.12, 0.3), 0x2a2a30, { at: [0, 0.06, 0] })
        .add(ball(0.11, 8), 0xe03030, { at: [-0.08, 0.2, 0] })
        .add(ball(0.11, 8), 0x3060e0, { at: [0.08, 0.2, 0] });
    else if (move === 'ice') k.add(rbox(0.5, 0.4, 0.5, 0.08), 0xbfe8ff, { at: [0, 0.2, 0] });
    else kit('foam', k);
    return k.build();
  });
}

const STRIP = 7;
const STRIP_COLOR = { cones: 0xff8a2a, oil: 0x6a4ad0, buggy: 0x3a78ff, ice: 0x8ad8ff, foam: 0xffffff } as const;
const o = new THREE.Object3D();

/** One boss' wind-up: the strip of road behind it that its move threatens, and what it holds up. */
class Windup {
  readonly group = new THREE.Group();
  private readonly mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  private readonly strip = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    this.mat,
    STRIP,
  );
  private prop: THREE.Mesh | null = null;
  private t = 0;

  constructor() {
    this.strip.frustumCulled = false;
    this.group.visible = false;
    this.group.add(this.strip);
  }

  /** `left`: the ticks until rider `id` lets `move` go, 0 when it isn't winding up. */
  update(
    w: World,
    M: typeof BOSS_MOVE,
    id: number,
    left: number,
    move: BossMove,
    dt: number,
    alpha: number,
    heads: readonly { readonly root: THREE.Object3D }[],
  ): void {
    this.t += dt;
    const b = w.riders[id];
    this.group.visible = !!b && left > 0;
    if (!b || left <= 0) return;
    const k = 1 - left / M.wind;
    this.mat.color.setHex(STRIP_COLOR[move]);
    this.mat.opacity = 0.18 + 0.22 * k + 0.12 * Math.sin(this.t * 18);
    const bz = b.pz + (b.z - b.pz) * alpha;
    const len = (M.back[1] - M.back[0]) / STRIP;
    for (let i = 0; i < STRIP; i++) {
      place(o, b.x, 0.05, bz - M.back[0] - (i + 0.5) * len);
      o.scale.set(M.side * 2, 1, len * 0.9);
      o.updateMatrix();
      this.strip.setMatrixAt(i, o.matrix);
    }
    this.strip.instanceMatrix.needsUpdate = true;
    const geo = propGeo(move);
    if (!this.prop) this.group.add((this.prop = new THREE.Mesh(geo, kitMaterial())));
    this.prop.geometry = geo;
    const head = heads[id]?.root;
    if (!head) return;
    this.prop.position.copy(head.position);
    this.prop.position.y += 2.5 + 0.15 * Math.sin(this.t * 10);
    this.prop.rotation.y = this.t * 3;
    this.prop.scale.setScalar(0.8 + 0.4 * k);
  }
}

/** One race's §3.3.110 effects. note() every event; update() every frame. */
export class GearFx {
  readonly group = new THREE.Group();
  private readonly cones = new Map<number, THREE.Mesh>();
  private readonly ice = new Set<number>();
  /** The ids on the road this frame, kept between frames (§3.3.120: no new Set a frame). */
  private readonly seen = new Set<number>();
  private readonly wind = new Windup();
  private wind2: Windup | null = null;
  /** §3.3.282: every ride's flame, by its top speed. */
  private readonly fire: Exhaust;
  private flights: { mesh: THREE.Mesh; from: [number, number]; to: number; t: number; miss: boolean }[] = [];
  private readonly foam: HTMLDivElement;
  /** G17: the licence classes' weapons at work, once their chunk is here. */
  private arms: ArmFx | null = null;

  constructor(
    private w: World,
    private readonly heads: readonly { readonly root: THREE.Object3D }[],
    private readonly k: Tables,
  ) {
    this.group.add(this.wind.group, (this.fire = new Exhaust(w.riders.length)).mesh);
    const f = (this.foam = document.createElement('div'));
    f.style.cssText =
      'position:fixed;inset:0;pointer-events:none;opacity:0;z-index:5;' +
      'background:radial-gradient(ellipse at center,transparent 42%,rgba(244,248,252,.95) 78%)';
    document.body.appendChild(f);
  }

  /** The race was re-simulated from the start (the highlight): everything drawn of the old run goes. */
  reset(w: World): void {
    this.w = w;
    for (const m of this.cones.values()) m.removeFromParent();
    this.cones.clear();
    for (const f of this.flights) f.mesh.removeFromParent();
    this.flights = [];
    this.arms?.reset(w);
  }

  note(e: SimEvent): void {
    const w = this.w;
    this.arms?.note(e);
    const near = (id: number) => Math.abs(w.riders[id].z - mine(w).z) < 30;
    if (e.type === 'bossWind' && near(e.rider)) sfx.tell();
    else if (e.type === 'bossMove') {
      if (e.move === 'ice') this.addIce();
      if (near(e.rider)) {
        if (e.move === 'oil') sfx.glug();
        else if (e.move === 'foam') sfx.spray(1);
        else if (e.move === 'cones') sfx.thunk(false);
      }
    } else if (e.type === 'cone' && near(e.rider)) sfx.thunk(false);
    else if (e.type === 'throw') {
      const r = w.riders[e.rider];
      const mesh = new THREE.Mesh(roadCone(), kitMaterial());
      mesh.scale.setScalar(0.7);
      this.group.add(mesh);
      this.flights.push({ mesh, from: [r.x, r.z], to: e.to, t: 0, miss: e.to < 0 });
      if (near(e.rider)) sfx.whoosh();
    } else if (e.type === 'hit' && w.riders[e.from].weapon === 'chicken' && near(e.from)) squeak();
  }

  /** The newest ice patch a boss left: drawn as the road's own ice is, slab by slab along the curve. */
  private addIce(): void {
    const h = this.w.hazards[this.w.hazards.length - 1];
    if (h?.kind !== 'ice' || this.ice.has(h.id)) return;
    this.ice.add(h.id);
    const n = Math.ceil(this.k.iceLen / 2);
    const m = new THREE.InstancedMesh(
      cached('gear:ice', () => new THREE.BoxGeometry(this.k.M.iceW, 0.03, 2.02)),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }),
      n,
    );
    (m.material as THREE.MeshBasicMaterial).opacity = 0.8;
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      place(o, h.cx, 0.02, h.z + i * 2 + 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setHex(i % 2 ? 0xcfeeff : 0xe4f6ff));
    }
    m.frustumCulled = false;
    this.group.add(m);
  }

  update(dt: number, alpha: number): void {
    const w = this.w;
    const M = this.k.M;
    if (!this.arms && armsHere()) {
      this.arms = armsHere()?.armFx(w, this.k) ?? null;
      if (this.arms) this.group.add(this.arms.group);
    }
    this.arms?.update(dt);
    this.fire.begin(dt);
    for (const r of w.riders) if (r.state === 'ride') this.fire.add(this.heads[r.id], r.top, r.speed, r.id);
    this.fire.end();
    // a boss' cones on the road
    const seen = this.seen;
    seen.clear();
    for (const s of w.slicks) {
      if (!s.cone) continue;
      seen.add(s.id);
      let m = this.cones.get(s.id);
      if (!m) {
        this.cones.set(s.id, (m = new THREE.Mesh(roadCone(), kitMaterial())));
        this.group.add(m);
      }
      place(m, s.x, 0, s.z, s.id);
    }
    for (const [id, m] of this.cones)
      if (!seen.has(id)) {
        m.removeFromParent();
        this.cones.delete(id);
      }
    // the wind-up: the road it threatens lights up behind the boss, and the boss holds up what is coming
    const move = M.by[w.div.env];
    this.wind.update(w, M, w.boss, w.bossT, move, dt, alpha, this.heads);
    // G18b: of two bosses the second has a move of its own
    if (w.twin) {
      if (!this.wind2) this.group.add((this.wind2 = new Windup()).group);
      this.wind2.update(w, M, w.twin.id, w.twin.bossT, M.twin[move], dt, alpha, this.heads);
    }
    // thrown cones in flight
    this.flights = this.flights.filter((f) => {
      f.t += dt / 0.35;
      const to = f.miss ? null : w.riders[f.to];
      const tx = to ? to.x : f.from[0];
      const tz = to ? to.z : f.from[1] + GEAR.throw;
      const k = Math.min(1, f.t);
      place(f.mesh, f.from[0] + (tx - f.from[0]) * k, 1.2 + 1.4 * k * (1 - k) * 4, f.from[1] + (tz - f.from[1]) * k);
      f.mesh.rotation.x += dt * 14;
      if (f.t < 1) return true;
      f.mesh.removeFromParent();
      return false;
    });
    // sprayed blind: foam at the edges of the view, clearing as it wears off
    const blind = mine(w).blindT / GEAR.blind;
    this.foam.style.opacity = blind > 0 ? String(Math.min(1, blind * 1.6)) : '0';
  }

  dispose(): void {
    this.foam.remove();
  }
}

/** The rubber chicken's squeak: a quick rising-then-falling square-wave honk. */
function squeak(): void {
  const out = bed();
  if (!out) return;
  const { ctx, bus } = out;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(700, now);
  osc.frequency.exponentialRampToValueAtTime(1500, now + 0.06);
  osc.frequency.exponentialRampToValueAtTime(600, now + 0.22);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
  osc.connect(g).connect(bus);
  osc.start(now);
  osc.stop(now + 0.26);
}
