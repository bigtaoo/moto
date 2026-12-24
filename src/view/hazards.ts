// What each division's roadside hazard looks like (cows, tumbleweeds, leaves, ice, a burst hydrant), what a licence
// class's road sends across (G18a, G18b: its look comes from that road's own chunk, zones/pack.ts), and the
// oil slicks poured from the oil can. Built from parts like everything else; the sim decides where they are.

import * as THREE from 'three';
import type { World } from '../sim/world';
import type { Hazard } from '../sim/types';
import { ARM } from '../sim/armKnacks';
import { HAZARD as H, OIL } from '../sim/fun';
import { ROAD_HAZARD } from '../sim/roads';
import { sledAt, spraying } from '../sim/hazards';
import { ROAD_HALF, TICK_HZ } from '../sim/config';
import { place } from './road';
import { rbox, ball } from './rider';
import { Kit, cached, kitMaterial, toonMaterial } from './toon';
import { sfx } from './audio';
import { mine } from './me';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const o = new THREE.Object3D();

/** A black-and-white cow, front +z, standing on y = 0. */
function cowGeo(): THREE.BufferGeometry {
  return cached('cow', () => {
    const k = new Kit(0.03)
      .add(rbox(0.9, 0.75, 1.7, 0.22), 0xf4f1ea, { at: [0, 1.05, 0] })
      .add(rbox(0.5, 0.5, 0.62, 0.15), 0xf4f1ea, { at: [0, 1.32, 1.05] })
      .add(rbox(0.44, 0.3, 0.26, 0.1), 0xf2a6a6, { at: [0, 1.2, 1.4] })
      .add(rbox(0.36, 0.3, 0.4, 0.1), 0x24242a, { at: [0.32, 1.25, -0.2], ink: false })
      .add(rbox(0.3, 0.36, 0.5, 0.1), 0x24242a, { at: [-0.3, 1.0, 0.35], ink: false })
      .add(rbox(0.25, 0.25, 0.3, 0.08), 0x24242a, { at: [0.2, 1.5, 1.05], ink: false })
      .add(rbox(0.3, 0.2, 0.3, 0.08), 0xf2a6a6, { at: [0, 0.68, -0.35] });
    for (const s of [-1, 1]) {
      k.add(new THREE.ConeGeometry(0.06, 0.2, 6), 0xe8dcb8, { at: [s * 0.2, 1.65, 1.0], rot: [0, 0, -s * 0.5] })
        .add(rbox(0.22, 0.08, 0.12, 0.03), 0x24242a, { at: [s * 0.32, 1.45, 0.95], ink: false })
        .add(ball(0.05), 0x111114, { at: [s * 0.2, 1.42, 1.34], ink: false });
      for (const z of [-0.6, 0.6])
        k.add(rbox(0.18, 0.7, 0.18, 0.06), 0xf4f1ea, { at: [s * 0.28, 0.35, z] }).add(
          rbox(0.2, 0.12, 0.2, 0.04),
          0x2a2622,
          { at: [s * 0.28, 0.06, z] },
        );
    }
    k.add(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 5), 0x24242a, {
      at: [0, 0.95, -0.95],
      rot: [0.4, 0, 0],
      ink: false,
    });
    return k.build();
  });
}

/** What a slick is poured from: its puddle, then the three bands of its sheen. */
const OILY = [0x17151f, 0x9a5ce0, 0x2fc4b2, 0xf0c838];
/** G17: where a wet mop went. */
const SOAPY = [0x4f9fd0, 0x8ccdf0, 0xdff4ff, 0xffffff];

/** A slick, flat on y = 0 at radius ~1: a lumpy puddle with a sheen and a glint. */
function slickGeo(wet = false): THREE.BufferGeometry {
  return cached(wet ? 'slick:wet' : 'slick', () => {
    const hue = wet ? SOAPY : OILY;
    const flat = [-Math.PI / 2, 0, 0] as [number, number, number];
    const k = new Kit(0);
    for (const [x, z, r] of [
      [0, 0, 0.82],
      [0.5, 0.32, 0.5],
      [-0.52, -0.3, 0.48],
      [0.25, -0.58, 0.38],
      [-0.4, 0.5, 0.34],
    ]) {
      k.add(new THREE.CircleGeometry(r, 16), hue[0], { at: [x, 0, z], rot: flat, ink: false });
    }
    // the sheen: three bands of colour, part way round
    [0.36, 0.45, 0.53].forEach((r, i) => {
      k.add(new THREE.RingGeometry(r, r + 0.08, 18, 1, 0.3 + i * 0.25, Math.PI * 1.1), hue[i + 1], {
        at: [0.08, 0.006, 0.05],
        rot: flat,
        ink: false,
      });
    });
    k.add(new THREE.CircleGeometry(0.14, 10), 0xf6f6ff, {
      at: [-0.32, 0.01, 0.28],
      rot: flat,
      scale: [1.6, 1, 1],
      ink: false,
    });
    return k.build();
  });
}

/** `heard`: this cow has mooed or this hydrant is spraying, as far as the sound goes. */
interface View {
  root: THREE.Object3D;
  spin?: THREE.Object3D;
  spray?: THREE.Mesh;
  /** G18b: the lamps by a sled's rails, lit while it is about to run. */
  lit?: THREE.Object3D;
  heard?: boolean;
}
/** How far ahead or behind the player a cow or hydrant is heard, m. */
const EAR = 26;

export class HazardView {
  readonly group = new THREE.Group();
  private readonly views = new Map<number, View>();
  private readonly slicks = new Map<number, THREE.Mesh>();
  /** The slicks on the road this frame, kept between frames (§3.3.120: no new Set a frame). */
  private readonly seen = new Set<number>();
  private readonly sprayMat = new THREE.MeshBasicMaterial({
    color: 0xd8f0ff,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  private t = 0;
  /** This race's own materials (freed with the race). */
  get materials(): THREE.Material[] {
    return [this.sprayMat, ...this.own];
  }
  private readonly own: THREE.Material[] = [];

  /**
   * `cross`: what the road's own chunk sends across it (forklifts, trolleys, baggage trains, teacups, sleds); without it the cow and the tumbleweed
   * stand in. `wet`: the rain's chunk draws the puddles; without it they lie there plain, never unseen.
   * `late`: the second road's looks and after (roadLate.ts); without it a cow stands in there too.
   */
  constructor(
    w: World,
    cross?: (part?: number) => THREE.BufferGeometry,
    wet = false,
    late: typeof import('./roadLate') | null = null,
  ) {
    const patches = w.hazards.filter((h) => h.kind === 'leaves' || h.kind === 'ice');
    if (patches.length) this.group.add(this.patchMesh(patches));
    for (const h of w.hazards) {
      if (h.kind === 'cow') this.add(h, { root: new THREE.Mesh(cowGeo(), kitMaterial()) });
      else if (h.kind === 'lift' || h.kind === 'cart')
        this.add(h, { root: new THREE.Mesh((cross ?? cowGeo)(), kitMaterial()) });
      else if (h.kind === 'tug') this.add(h, { root: new THREE.Mesh((cross ?? cowGeo)(h.w && 1), kitMaterial()) });
      else if (h.kind === 'sled') {
        const v: View = { root: new THREE.Mesh((cross ?? cowGeo)(), kitMaterial()) };
        if (cross) {
          const rails = new THREE.Mesh(cross(1), kitMaterial());
          const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
          this.own.push(mat);
          v.lit = new THREE.Mesh(cross(2), mat);
          for (const m of [rails, v.lit]) place(m, 0, 0, h.z, -Math.PI / 2);
          this.group.add(rails, v.lit);
        }
        this.add(h, v);
      } else if (h.kind === 'puddle' && !wet) {
        const root = new THREE.Mesh(slickGeo(), kitMaterial());
        const len = h.len ?? 0;
        place(root, h.cx, 0.03, h.z + len / 2);
        root.scale.set(h.w / 2, 1, len / 2);
        this.add(h, { root });
      } else if (h.kind === 'weed' || h.kind === 'cup') {
        if (cross) {
          this.add(h, { root: new THREE.Mesh(cross(), kitMaterial()) });
          continue;
        }
        const spin = new THREE.Mesh((late?.weedGeo ?? cowGeo)(), kitMaterial());
        spin.position.y = H.weed.r;
        const root = new THREE.Group();
        root.add(spin);
        this.add(h, { root, spin });
      } else if (h.kind === 'hydrant') {
        const root = new THREE.Group();
        const spray = new THREE.Mesh(late?.sprayGeo(), this.sprayMat);
        spray.position.y = 0.52;
        // +x of the cone is sim -side (towards the road): world x is sim -x
        spray.rotation.y = h.side > 0 ? 0 : Math.PI;
        root.add(new THREE.Mesh((late?.hydrantGeo ?? cowGeo)(), kitMaterial()), spray);
        place(root, h.x, 0, h.z);
        this.add(h, { root, spray });
      }
    }
  }

  private add(h: Hazard, v: View): void {
    this.views.set(h.id, v);
    this.group.add(v.root);
  }

  /** Every leaf or ice slab of every patch, in one instanced mesh, laid along the road's curve. */
  private patchMesh(ps: Hazard[]): THREE.InstancedMesh {
    const ice = ps[0].kind === 'ice';
    let rnd = 12345;
    const r = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    const parts: { x: number; z: number; yaw: number; c: number }[] = [];
    for (const h of ps) {
      const len = H[h.kind as 'leaves' | 'ice'].len;
      if (ice)
        for (let z = 0; z < len; z += 2)
          parts.push({ x: h.cx, z: h.z + z + 1, yaw: 0, c: z % 4 ? 0xcfeeff : 0xe4f6ff });
      else
        for (let i = 0; i < len * 7; i++)
          parts.push({
            x: h.cx + (r() - 0.5) * h.w,
            z: h.z + r() * len,
            yaw: r() * 6.3,
            c: [0xe2762a, 0xc8462a, 0xf0b23a, 0xa8562a][i % 4],
          });
    }
    const geo = ice
      ? new THREE.BoxGeometry(7, 0.03, 2.02)
      : new THREE.CircleGeometry(0.24, 5).rotateX(-Math.PI / 2).scale(1, 1, 0.65);
    const mat = toonMaterial(ice ? { transparent: true, opacity: 0.8 } : {});
    this.own.push(mat);
    const m = new THREE.InstancedMesh(geo, mat, parts.length);
    const c = new THREE.Color();
    parts.forEach((p, i) => {
      place(o, p.x, ice ? 0.02 : 0.03 + (i % 3) * 0.004, p.z, p.yaw);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setHex(p.c));
    });
    m.frustumCulled = false;
    return m;
  }

  update(w: World, dt: number, alpha: number): void {
    this.t += dt;
    for (const h of w.hazards) {
      const v = this.views.get(h.id);
      if (!v) continue;
      const dz = Math.abs(h.z - mine(w).z);
      if (h.kind === 'cow') {
        if (!v.heard && dz < EAR) {
          v.heard = true;
          sfx.moo(1 - dz / EAR);
        }
        const x = lerp(h.px, h.x, alpha);
        place(v.root, x, Math.abs(Math.sin(this.t * 5 + h.id)) * 0.05, h.z, (-h.side * Math.PI) / 2);
      } else if (h.kind === 'lift') {
        if (!v.heard && dz < EAR) {
          v.heard = true;
          sfx.ui('toot', 0.7 * (1 - dz / EAR) + 0.2);
        }
        place(v.root, lerp(h.px, h.x, alpha), 0, h.z, (-h.side * Math.PI) / 2);
      } else if (h.kind === 'tug') {
        // the tug toots for the train; both go from one side straight back to the other, out of sight
        if (!h.w && !v.heard && dz < EAR) {
          v.heard = true;
          sfx.ui('toot', 0.7 * (1 - dz / EAR) + 0.2, 0.8);
        }
        const x = Math.abs(h.x - h.px) > 2 ? h.x : lerp(h.px, h.x, alpha);
        v.root.visible = Math.abs(x) < ROAD_HALF + 2.6;
        place(v.root, x, 0, h.z, (-h.side * Math.PI) / 2);
      } else if (h.kind === 'cup') {
        // round and round, and faster for a while once somebody has given it a push
        v.root.userData.a = (v.root.userData.a ?? h.id) + dt * (h.t > 0 ? 9 : 2.6);
        place(v.root, lerp(h.px, h.x, alpha), 0, h.z, v.root.userData.a);
      } else if (h.kind === 'sled') {
        const { wait } = sledAt(w.tick, h.phase);
        if (v.lit)
          v.lit.visible = wait < ROAD_HAZARD.sled.warn * TICK_HZ && (wait === 0 || Math.floor(this.t * 9) % 2 === 0);
        // it goes off with a clang, every time
        if (!wait && !v.heard && dz < EAR * 1.5) sfx.ui('clang', 0.5 * (1 - dz / EAR / 1.5) + 0.1, 0.7);
        v.heard = !wait;
        place(v.root, lerp(h.px, h.x, alpha), 0, h.z, -Math.PI / 2);
      } else if (h.kind === 'cart') {
        const x = Math.abs(h.x - h.px) > 2 ? h.x : lerp(h.px, h.x, alpha);
        v.root.visible = h.t === 0 && Math.abs(x) < ROAD_HALF + 1.8;
        place(v.root, x, 0, h.z, (-h.side * Math.PI) / 2 + Math.sin(this.t * 17 + h.id) * 0.05);
      } else if (h.kind === 'weed') {
        const x = Math.abs(h.x - h.px) > 2 ? h.x : lerp(h.px, h.x, alpha);
        v.root.visible = h.t === 0 && Math.abs(x) < ROAD_HALF + 1.8;
        place(v.root, x, Math.abs(Math.sin(this.t * 6 + h.id)) * 0.35, h.z);
        if (v.spin) v.spin.rotation.z = x / H.weed.r;
      } else if (h.kind === 'hydrant') {
        const on = spraying(w, h);
        if (v.spray) v.spray.visible = on;
        if (on && !v.heard && dz < EAR) sfx.spray(1 - dz / EAR);
        v.heard = on;
        if (on) v.spray?.scale.set(0.9 + Math.random() * 0.15, 1 + Math.random() * 0.25, 1 + Math.random() * 0.25);
      }
    }
    const seen = this.seen;
    seen.clear();
    for (const s of w.slicks) {
      if (s.cone || s.bag) continue; // a boss' cone: drawn by ./gear; a suitcase (G17): by ./rideFx
      seen.add(s.id);
      let m = this.slicks.get(s.id);
      if (!m) {
        m = new THREE.Mesh(slickGeo(s.wet), kitMaterial());
        this.slicks.set(s.id, m);
        this.group.add(m);
      }
      place(m, s.x, 0.03, s.z, s.id * 2.4);
      // pours out over a few frames
      const grow = Math.min(1, ((s.wet ? ARM.mop.life : OIL.life) - s.t + 1) / 8) * (1 + (s.big ?? 0) * 1e-3);
      m.scale.set(OIL.halfW * 1.15 * grow, 1, OIL.halfZ * 1.15 * grow);
    }
    for (const [id, m] of this.slicks)
      if (!seen.has(id)) {
        m.removeFromParent();
        this.slicks.delete(id);
      }
  }
}
