// The landmarks' moving parts (T09 3.3.128), one InstancedMesh per kind for the whole race (moverModels.ts
// says what moves and how). Every frame, only the landmarks the camera can see get their parts posed: their
// instance matrices are written to the front of the buffer, the mesh draws that many, and a kind with none in
// sight draws nothing at all (so a windmill 400 m back costs no draw call). Nothing is rebuilt, only matrices.

import * as THREE from 'three';
import type { Mark } from './env';
import { RIGS, type Rig } from './moverModels';
import { kitMaterial } from './toon';

/** A landmark that has a moving part: its kind, where it stands (its model matrix), and where it is along the road. */
export interface Moving {
  kind: Mark;
  m: THREE.Matrix4;
  x: number;
  z: number;
}

interface Rigged {
  rig: Rig;
  mesh: THREE.InstancedMesh;
  bases: THREE.Matrix4[];
  phases: number[];
  spheres: THREE.Sphere[];
}

const frustum = new THREE.Frustum();
const view = new THREE.Matrix4();
const local = new THREE.Matrix4();
const world = new THREE.Matrix4();

/** A landmark's phase 0..1, from where it stands: no two neighbours in step, and the same every time. */
export const phaseOf = (x: number, z: number) => (((z * 0.6180339887 + x * 0.1) % 1) + 1) % 1;

export class Movers {
  readonly meshes: THREE.InstancedMesh[] = [];
  private readonly sets: Rigged[] = [];
  /** Scene seconds since the race was built (stopped in a hitstop, slowed in slow motion, as the weather's). */
  private t = 0;

  constructor(items: readonly Moving[]) {
    const kinds = new Map<Mark, Moving[]>();
    for (const it of items) {
      if (!RIGS[it.kind]) continue;
      const list = kinds.get(it.kind);
      if (list) list.push(it);
      else kinds.set(it.kind, [it]);
    }
    for (const [kind, list] of kinds) {
      const rig = RIGS[kind] as Rig;
      const mesh = new THREE.InstancedMesh(rig.geo(), kitMaterial(), list.length * rig.n);
      // culled here, landmark by landmark (see animate)
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.count = 0;
      mesh.visible = false;
      mesh.name = `movers:${kind}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes.push(mesh);
      this.sets.push({
        rig,
        mesh,
        bases: list.map((it) => it.m),
        phases: list.map((it) => phaseOf(it.x, it.z)),
        spheres: list.map((it) => {
          const at = new THREE.Vector3(0, rig.cy, 0).applyMatrix4(it.m);
          return new THREE.Sphere(at, rig.r * it.m.getMaxScaleOnAxis());
        }),
      });
    }
  }

  /** Moves the clock on by `dt` and poses the parts of every landmark `cam` can see. */
  animate(dt: number, cam: THREE.Camera): void {
    this.t += dt;
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const s of this.sets) {
      let k = 0;
      for (let j = 0; j < s.bases.length; j++) {
        if (!frustum.intersectsSphere(s.spheres[j])) continue;
        for (let i = 0; i < s.rig.n; i++) {
          s.rig.pose(this.t, i, s.phases[j], local);
          s.mesh.setMatrixAt(k++, world.multiplyMatrices(s.bases[j], local));
        }
      }
      s.mesh.count = k;
      s.mesh.visible = k > 0;
      if (k) {
        s.mesh.instanceMatrix.clearUpdateRanges();
        s.mesh.instanceMatrix.addUpdateRange(0, k * 16);
        s.mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  /** How many parts are posed now, by kind (for the tests). */
  posed(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const s of this.sets) out[s.mesh.name.slice(7)] = s.mesh.count;
    return out;
  }
}
