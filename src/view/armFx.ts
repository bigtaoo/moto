// What the licence classes' weapons do in a race, seen and heard (G17, src/sim/armKnacks.ts): each one's fall
// (./armFalls), the plunger left on a head, a loaf breaking in two, and the sound each lands with. In the weapons' own
// chunk (./armPack), run by ./gear. Nothing is pinned to the player's view: it is all on the road.

import * as THREE from 'three';
import { NEW_KINDS, type WeaponKind } from '../sim/config';
import type { NewArm } from '../sim/arms';
import type { SimEvent } from '../sim/types';
import type { World } from '../sim/world';
import { Fall } from './armFalls';
import { bed, sfx } from './audio';
import type { Fx } from './fx';
import { mine } from './me';
import { kit } from './newArms';
import type { Ragdoll } from './ragdoll';
import { ball } from './rider';
import { place, toWorld } from './road';
import { Kit, cached, kitMaterial } from './toon';

/** What the scene lends it. */
export interface Stage {
  rags: readonly Ragdoll[];
  fx: Fx;
}

const isNew = (k: WeaponKind | null | undefined): k is NewArm => !!k && (NEW_KINDS as readonly string[]).includes(k);

const cup = () =>
  cached('arms:cup', () => {
    const k = new Kit(0.02);
    kit('plunger', k);
    return k.build();
  });
/** Half a loaf, the crumb showing where it went. */
const half = () =>
  cached('arms:half', () =>
    new Kit(0.02)
      .add(ball(0.12, 12), 0xd9923e, { at: [0, 0, 0], scale: [0.95, 0.85, 2.9] })
      .add(new THREE.CylinderGeometry(0.1, 0.11, 0.06, 12), 0xfff0cc, { at: [0, 0, 0.3], rot: [Math.PI / 2, 0, 0] })
      .build(),
  );

interface Bit {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
}

const HEAD = 0;
const up = new THREE.Vector3();
const from = new THREE.Vector3();
const to = new THREE.Vector3();
const FORE = new THREE.Vector3(0, 0, 1);

export class ArmFx {
  readonly group = new THREE.Group();
  /** Who is coming off under which of them, by rider. */
  private readonly falls = new Map<number, Fall>();
  private readonly cups = new Map<number, THREE.Mesh>();
  /** Crashes noted since the last frame: the scene throws the body first, and the fall takes it over. */
  private due: { arm: NewArm; rider: number; speed: number; vx: number }[] = [];
  private bits: Bit[] = [];

  constructor(
    private w: World,
    private readonly on: Stage,
  ) {}

  /** The race was re-simulated from the start (the highlight): what was drawn of the old run goes. */
  reset(w: World): void {
    this.w = w;
    this.due = [];
    for (const i of [...this.falls.keys()]) this.drop(i);
    for (const b of this.bits) b.mesh.removeFromParent();
    this.bits = [];
  }

  private near = (id: number): boolean => Math.abs(this.w.riders[id].z - mine(this.w).z) < 30;

  note(e: SimEvent): void {
    const w = this.w;
    if (e.type === 'crash' && isNew(e.arm)) this.due.push({ arm: e.arm, rider: e.rider, speed: e.speed, vx: e.vx });
    else if (e.type === 'broke') this.snap(e.rider);
    else if (e.type === 'hit' && this.near(e.from)) {
      const k = w.riders[e.from].weapon;
      if (isNew(k)) SOUND[k]();
      if (k === 'mop') {
        const r = w.riders[e.to];
        this.on.fx.spray(r.x, r.z, 14, 10, Math.random, w.night === true);
      }
    }
  }

  /** The loaf goes: two halves end over end, up and to either side. */
  private snap(id: number): void {
    const r = this.w.riders[id];
    if (this.near(id)) sfx.thunk(true);
    if (this.near(id)) tone('square', [1100, 240], 0.07, 0.1);
    for (const s of [-1, 1]) {
      const mesh = new THREE.Mesh(half(), kitMaterial());
      this.group.add(mesh);
      this.bits.push({ mesh, x: r.x + s * 0.4, y: 1.5, z: r.z + 0.5, vx: s * 2.6, vy: 5.5, vz: r.speed * 0.8, t: 0 });
    }
  }

  update(dt: number): void {
    for (const d of this.due) {
      const rag = this.on.rags[d.rider];
      this.drop(d.rider);
      if (rag?.active) this.falls.set(d.rider, new Fall(d.arm, rag, d.speed, d.vx, this.heard));
    }
    this.due.length = 0;
    this.falls.forEach((f, i) => {
      f.after();
      const p = f.points;
      if (!this.on.rags[i].active) this.drop(i);
      else if (f.arm === 'plunger' && p) this.wear(i, p);
    });
    this.bits = this.bits.filter((b) => {
      b.t += dt;
      b.vy -= 18 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.y < 0.1 && b.vy < 0) {
        b.y = 0.1;
        b.vy *= -0.4;
        b.vx *= 0.6;
        b.vz *= 0.6;
      }
      place(b.mesh, b.x, b.y, b.z);
      b.mesh.rotateX(b.t * (b.t < 1 ? 11 : 0));
      if (b.t < 2.5) return true;
      b.mesh.removeFromParent();
      return false;
    });
  }

  private readonly heard = {
    slam: (x: number, z: number, v: number): void => {
      this.on.fx.puff(x, z, v, Math.random);
      if (Math.abs(z - mine(this.w).z) < 30) sfx.thunk(v > 8);
    },
    pop: (x: number, z: number): void => {
      if (Math.abs(z - mine(this.w).z) < 30) tone('sine', [240, 900, 520], 0.16, 0.3);
      this.on.fx.puff(x, z, 6, Math.random);
    },
  };

  /** The plunger, cup down on the head, for as long as the body is about. */
  private wear(i: number, p: readonly THREE.Vector3[]): void {
    let m = this.cups.get(i);
    if (!m) {
      this.cups.set(i, (m = new THREE.Mesh(cup(), kitMaterial())));
      this.group.add(m);
    }
    up.copy(p[1]).add(p[2]).multiplyScalar(0.5).sub(p[HEAD]).negate().normalize();
    // the model points +z with the mouth of the cup 0.99 out: that end sits just inside the crown
    from.copy(p[HEAD]).addScaledVector(up, 0.12 + 0.99);
    toWorld(from.x, from.y, from.z, m.position);
    toWorld(p[HEAD].x, p[HEAD].y, p[HEAD].z, to);
    m.quaternion.setFromUnitVectors(FORE, to.sub(m.position).normalize());
  }

  private drop(i: number): void {
    const f = this.falls.get(i);
    if (f) {
      const rag = this.on.rags[i];
      rag.group.scale.y = 1;
      rag.group.position.y = 0;
      this.falls.delete(i);
    }
    this.cups.get(i)?.removeFromParent();
    this.cups.delete(i);
  }
}

/** What each lands with, over the blow's own thump. */
const SOUND: Record<NewArm, () => void> = {
  plunger: () => tone('sine', [180, 620], 0.12, 0.3),
  baguette: () => tone('square', [820, 300], 0.05, 0.08),
  hammer: () => tone('triangle', [980, 1500, 700], 0.18, 0.24),
  mop: () => sfx.ui('splash', 0.5, 1.2),
  sign: () => tone('triangle', [523, 520, 516], 0.7, 0.2),
};

/** One short note that slides through `hz`. */
function tone(type: OscillatorType, hz: readonly number[], len: number, vol: number): void {
  const out = bed();
  if (!out) return;
  const { ctx, bus } = out;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz[0], now);
  for (let i = 1; i < hz.length; i++) osc.frequency.exponentialRampToValueAtTime(hz[i], now + (len * i) / hz.length);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(vol, now + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, now + len);
  osc.connect(g).connect(bus);
  osc.start(now);
  osc.stop(now + len + 0.02);
}
