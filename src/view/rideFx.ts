// What the licence classes' rides do in a race, seen and heard (G17, src/sim/rideKnacks.ts): the mower's clippings
// blowing back over the road, a suitcase thrown off and lying there, the dodgem's thump, the duck's bounce, the
// drip. In the rides' own chunk (./ridePack). Nothing is pinned to the player: it all happens on the road.

import * as THREE from 'three';
import type { SimEvent } from '../sim/types';
import type { World } from '../sim/world';
import { bed, sfx } from './audio';
import type { Fx } from './fx';
import { mine } from './me';
import { ball, rbox } from './rider';
import { place } from './road';
import { Kit, cached, kitMaterial } from './toon';

const BLADES = 70;
const LIFE = 0.75;
const CASES = [0x3a6ea8, 0xc0503a, 0x4d9a68, 0xd8a23a];
const o = new THREE.Object3D();

const caseGeo = (color: number) =>
  cached(`rides:case:${color}`, () =>
    new Kit(0.03)
      .add(rbox(0.95, 0.32, 0.66, 0.06), color, { at: [0, 0.18, 0] })
      .add(rbox(0.97, 0.07, 0.68, 0.02), 0x2a2a30, { at: [0, 0.18, 0], ink: false })
      .add(rbox(0.3, 0.07, 0.07, 0.02), 0x2a2a30, { at: [0, 0.18, 0.37] })
      .add(ball(0.05, 6), 0xd4b04a, { at: [-0.3, 0.2, 0.34], ink: false })
      .add(ball(0.05, 6), 0xd4b04a, { at: [0.3, 0.2, 0.34], ink: false })
      .build(),
  );

interface Blade {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
}

export class RideFx {
  readonly group = new THREE.Group();
  private readonly cases = new Map<number, { mesh: THREE.Mesh; from: [number, number]; t: number }>();
  private readonly seen = new Set<number>();
  private grass: THREE.InstancedMesh | null = null;
  private blades: Blade[] = [];
  private due = 0;

  constructor(
    private w: World,
    private readonly fx: Fx,
  ) {}

  /** The race was re-simulated from the start (the highlight): what was drawn of the old run goes. */
  reset(w: World): void {
    this.w = w;
    for (const c of this.cases.values()) c.mesh.removeFromParent();
    this.cases.clear();
    this.blades = [];
  }

  note(e: SimEvent): void {
    const w = this.w;
    if (e.type === 'bag') sfx.thunk(true);
    else if (e.type === 'drip') {
      if (e.rider === mine(w).id) tone('sine', [660, 990], 0.14, 0.05);
    } else if (e.type === 'bump') {
      const r = w.riders[e.from];
      const to = w.riders[e.to];
      this.fx.sparks((r.x + to.x) / 2, 0.5, (r.z + to.z) / 2, e.side, true, Math.random);
      tone('triangle', [190, 70], 0.2, 0.3);
    } else if (e.type === 'boing') {
      const r = w.riders[e.rider];
      this.fx.dust(r.x, r.z, 12, Math.random);
      tone('triangle', [150, 520, 260, 420, 300], 0.5, 0.26);
    }
  }

  update(dt: number): void {
    this.luggage(dt);
    this.clippings(dt);
  }

  /** The suitcases on the road: each comes off its cart in an arc, then lies where the sim has it. */
  private luggage(dt: number): void {
    const { seen, w } = this;
    seen.clear();
    for (const s of w.slicks) {
      if (!s.bag) continue;
      seen.add(s.id);
      let c = this.cases.get(s.id);
      if (!c) {
        const r = w.riders[s.by];
        c = { mesh: new THREE.Mesh(caseGeo(CASES[s.id % CASES.length]), kitMaterial()), from: [r.x, r.z], t: 0 };
        this.cases.set(s.id, c);
        this.group.add(c.mesh);
      }
      c.t = Math.min(1, c.t + dt / 0.35);
      const { t, from } = c;
      place(
        c.mesh,
        from[0] + (s.x - from[0]) * t,
        1.1 * (1 - t) + 2.4 * t * (1 - t),
        from[1] + (s.z - from[1]) * t,
        s.id,
      );
      c.mesh.rotateX((1 - t) * 7);
    }
    for (const [id, c] of this.cases)
      if (!seen.has(id)) {
        c.mesh.removeFromParent();
        this.cases.delete(id);
      }
  }

  private clippings(dt: number): void {
    const w = this.w;
    const p = mine(w);
    const on = w.vehicle === MOWER || !!w.build?.knack.mow;
    if (!on && !this.blades.length) return;
    if (on && p.state === 'ride' && p.speed > 10) {
      this.due += dt * p.speed * 2.2 * this.fx.scale;
      for (; this.due >= 1; this.due--) {
        if (this.blades.length >= BLADES) continue;
        this.blades.push({
          x: p.x + 0.55,
          y: 0.3,
          z: p.z - 0.2,
          vx: 0.4 + Math.random() * 1.8,
          vy: 1.6 + Math.random() * 2.2,
          vz: p.speed * (0.25 + Math.random() * 0.3),
          age: 0,
        });
      }
    }
    const g = (this.grass ??= this.sow());
    let n = 0;
    this.blades = this.blades.filter((b) => {
      b.age += dt;
      if (b.age > LIFE) return false;
      b.vy -= 7 * dt;
      b.x += b.vx * dt;
      b.y = Math.max(0.04, b.y + b.vy * dt);
      b.z += b.vz * dt;
      place(o, b.x, b.y, b.z, b.age * 9 + b.vx * 5);
      o.rotateX(b.age * 12);
      o.scale.setScalar(1 - (b.age / LIFE) * 0.6);
      o.updateMatrix();
      g.setMatrixAt(n++, o.matrix);
      return true;
    });
    g.count = n;
    g.instanceMatrix.needsUpdate = true;
    o.scale.setScalar(1);
  }

  private sow(): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(
      cached('rides:blade', () => new THREE.ConeGeometry(0.05, 0.26, 4)),
      new THREE.MeshBasicMaterial({ color: 0x5cb53e }),
      BLADES,
    );
    m.frustumCulled = false;
    this.group.add(m);
    return m;
  }
}

/** The mower's number in VEHICLES (src/sim/rides.ts puts it first of the new ones). */
const MOWER = 6;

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
