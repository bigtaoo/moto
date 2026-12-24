// Night's fake light (T09, §3.3.125): streetlights along the road and the lamps of every car and scooter,
// all of it glow drawn in code. Nothing here lights anything: no light sources, no shadow maps, no
// textures. A glow is a fan of triangles, bright in the middle and black at the rim, added onto whatever is
// behind it, so it reads as light on the road and haze round a lamp.
//
// Three draw calls in all: the poles, the streetlights' glow (one mesh each for the whole course), and one
// instanced rig riding with the cars and the riders. Night's shorter fog (daytime.ts) leaves at least that
// many far chunks undrawn (§3.3.125 measured it per zone).

import * as THREE from 'three';
import type { Road } from '../sim/road';
import { ROAD_HALF } from '../sim/config';
import { place, toWorld } from './road';

/** Metres between streetlights; they alternate sides, so each side has one every twice this. */
const EVERY = 40;
const POLE_X = ROAD_HALF + 2.6;
const HEAD_X = ROAD_HALF - 0.2;
const HEAD_Y = 6.2;

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];

const LAMP: RGB = [1, 0.88, 0.62];
const HALO: RGB = [0.22, 0.17, 0.09];
const POOL: RGB = [0.26, 0.2, 0.1];
const HEAD: RGB = [0.85, 0.82, 0.7];
const BEAM: RGB = [0.12, 0.115, 0.09];
const TAIL: RGB = [0.95, 0.12, 0.08];

/** Triangles with corner colours, built in whatever frame the caller maps them through. */
class Fans {
  readonly pos: number[] = [];
  readonly col: number[] = [];

  /** An ellipse round `c` spanned by `a` and `b`, coloured `k` at the centre and black at the rim. */
  fan(c: V3, a: V3, b: V3, k: RGB, n = 12): void {
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * Math.PI * 2;
      const t1 = ((i + 1) / n) * Math.PI * 2;
      const p = (t: number): V3 => [
        c[0] + a[0] * Math.cos(t) + b[0] * Math.sin(t),
        c[1] + a[1] * Math.cos(t) + b[1] * Math.sin(t),
        c[2] + a[2] * Math.cos(t) + b[2] * Math.sin(t),
      ];
      this.tri(c, p(t0), p(t1), k, [0, 0, 0], [0, 0, 0]);
    }
  }

  /** An upright box from (x, y0) to (x, y1) at z, `w` thick, in one colour (a pole). */
  post(x: number, y0: number, y1: number, z: number, w: number, k: RGB): void {
    const h = w / 2;
    const corners: [number, number][] = [
      [-h, -h],
      [h, -h],
      [h, h],
      [-h, h],
    ];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i];
      const [bx, bz] = corners[(i + 1) % 4];
      this.quad([x + ax, y0, z + az], [x + bx, y0, z + bz], [x + bx, y1, z + bz], [x + ax, y1, z + az], k);
    }
  }

  /** A level bar from x0 to x1 at height y (the lamp's arm over the road). */
  bar(x0: number, x1: number, y: number, z: number, w: number, k: RGB): void {
    const h = w / 2;
    this.quad([x0, y - h, z - h], [x1, y - h, z - h], [x1, y + h, z - h], [x0, y + h, z - h], k);
    this.quad([x0, y + h, z - h], [x1, y + h, z - h], [x1, y + h, z + h], [x0, y + h, z + h], k);
    this.quad([x0, y - h, z + h], [x1, y - h, z + h], [x1, y - h, z - h], [x0, y - h, z - h], k);
  }

  private quad(a: V3, b: V3, c: V3, d: V3, k: RGB): void {
    this.tri(a, b, c, k, k, k);
    this.tri(a, c, d, k, k, k);
  }

  private tri(a: V3, b: V3, c: V3, ka: RGB, kb: RGB, kc: RGB): void {
    this.pos.push(...a, ...b, ...c);
    this.col.push(...ka, ...kb, ...kc);
  }

  /** As a geometry, every point first taken through `map` (sim to world, or nothing). */
  geometry(map?: (p: THREE.Vector3) => void): THREE.BufferGeometry {
    if (map) {
      const v = new THREE.Vector3();
      for (let i = 0; i < this.pos.length; i += 3) {
        v.set(this.pos[i], this.pos[i + 1], this.pos[i + 2]);
        map(v);
        this.pos[i] = v.x;
        this.pos[i + 1] = v.y;
        this.pos[i + 2] = v.z;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * Added glow. Fog would pull a far glow toward the fog's colour and add that, a bright smear where the
 * lamps fade out; here the fog takes the glow down to nothing instead.
 */
function glowMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    // light added to light comes to the same in any order: the two passes three.js gives a see-through thing with two
    // sides only cost it the shader's look-up four times a frame (§3.3.218)
    forceSinglePass: true,
  });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <fog_fragment>',
      '#ifdef USE_FOG\n\tgl_FragColor.rgb *= 1.0 - smoothstep( fogNear, fogFar, vFogDepth );\n#endif',
    );
  };
  m.customProgramCacheKey = () => 'glow';
  return m;
}

/**
 * How far above a car's lamps the rider's sit in the shared rig. One instanced mesh draws both: a car's
 * instance leaves the rider's half this high over it, a rider's is lowered by this so its half is on the
 * road and the car's is as far below. Either way the half not wanted is past the far plane (fog far, at most
 * 370 m) and fogged to nothing, so it costs a few dozen culled triangles, not a draw call.
 */
const PARK = 1000;

/**
 * The lamps in a vehicle's own frame (+z ahead). A car: the beam on the road, two headlamps, two tail lamps.
 * PARK above it, a rider: one headlamp and its beam, one tail lamp.
 */
function rig(): THREE.BufferGeometry {
  const f = new Fans();
  // §3.3.129: the beams lie flat in the vehicle's frame, so where the road rolls or banks under a 13 m beam
  // its far part sank up to 0.4 m into the road and was cut off along the road's triangles (17-37% of car
  // beams, every zone but the flat coast). Held this high, none is cut; soft added light floating a little
  // over the road does not show from the chase camera.
  f.fan([0, 0.4, 7.5], [3.2, 0, 0], [0, 0, 5.5], BEAM, 16);
  for (const x of [-0.62, 0.62]) {
    f.fan([x, 0.72, 2.28], [0.38, 0, 0], [0, 0.24, 0], HEAD);
    f.fan([x, 0.78, -2.26], [0.42, 0, 0], [0, 0.26, 0], TAIL);
  }
  f.fan([0, PARK + 0.2, 3.8], [1.3, 0, 0], [0, 0, 2.8], BEAM, 14);
  f.fan([0, PARK + 0.95, 0.9], [0.22, 0, 0], [0, 0.18, 0], HEAD);
  f.fan([0, PARK + 0.7, -0.85], [0.26, 0, 0], [0, 0.2, 0], TAIL);
  return f.geometry();
}

const o = new THREE.Object3D();
const down = new THREE.Matrix4().makeTranslation(0, -PARK, 0);

export class NightGlow {
  readonly group = new THREE.Group();
  /** Every car's and riding rider's lamps (see PARK). */
  private readonly lamps: THREE.InstancedMesh;
  private n = 0;

  /** The streetlights of a course `length` long, kept off its trails and out of the landmarks' ground. */
  constructor(length: number, R: Road, keepOut?: (x: number, z: number) => boolean) {
    const poles = new Fans();
    const glow = new Fans();
    const pole: RGB = [0.16, 0.17, 0.21];
    for (let i = 0, z = EVERY / 2; z < length + 300; z += EVERY, i++) {
      const s = i % 2 ? 1 : -1;
      if (R.cuts.some((c) => c.side === s && z > c.z0 - 10 && z < c.z1 + 10)) continue;
      if (keepOut?.(s * POLE_X, z)) continue;
      poles.post(s * POLE_X, -0.2, HEAD_Y + 0.15, z, 0.2, pole);
      poles.bar(s * POLE_X, s * (HEAD_X - 0.3), HEAD_Y + 0.1, z, 0.14, pole);
      // the lamp, the haze round it (upright, facing down the road both ways) and its pool on the road
      glow.fan([s * HEAD_X, HEAD_Y - 0.05, z], [0.42, 0, 0], [0, 0.2, 0], LAMP, 10);
      glow.fan([s * HEAD_X, HEAD_Y - 0.3, z], [1.5, 0, 0], [0, 1.3, 0], HALO, 14);
      glow.fan([s * (HEAD_X - 1.6), 0.05, z], [4.6, 0, 0], [0, 0, 6.5], POOL, 16);
    }
    const toW = (p: THREE.Vector3) => toWorld(p.x, p.y, p.z, p);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const add = glowMaterial();
    const lampGlow = new THREE.Mesh(glow.geometry(toW), add);
    lampGlow.renderOrder = 2;
    this.lamps = new THREE.InstancedMesh(rig(), add, 64);
    this.lamps.frustumCulled = false;
    this.lamps.renderOrder = 2;
    this.lamps.count = 0;
    this.group.add(new THREE.Mesh(poles.geometry(toW), mat), lampGlow, this.lamps);
  }

  begin(): void {
    this.n = 0;
  }

  /** A car at sim (x, z); `back` true for one coming the other way. */
  car(x: number, z: number, back: boolean): void {
    if (this.n >= this.lamps.instanceMatrix.count) return;
    place(o, x, 0, z, back ? Math.PI : 0);
    o.updateMatrix();
    this.lamps.setMatrixAt(this.n++, o.matrix);
  }

  /** A riding rider at sim (x, z), turned `yaw` off the road's line. */
  rider(x: number, z: number, yaw: number): void {
    if (this.n >= this.lamps.instanceMatrix.count) return;
    place(o, x, 0, z, yaw);
    o.updateMatrix();
    this.lamps.setMatrixAt(this.n++, o.matrix.multiply(down));
  }

  end(): void {
    this.lamps.count = this.n;
    this.lamps.instanceMatrix.needsUpdate = true;
  }
}
