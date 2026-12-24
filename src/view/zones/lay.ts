// What a licence road paints on the ground beside it (G18b): several bands on both sides, drawn as one mesh a
// slice. A strip of its own each would be up to thirty draw calls for a few lines of paint.

import * as THREE from 'three';
import { CHUNK, type Chunks } from '../chunks';
import { groundLift } from '../track';

/** A band's columns on the right side, its height over the drawn ground, and its colour along the course. */
export type Band = [xs: number[], y: number, c: (z: number) => THREE.Color];

export function lay(C: Chunks, length: number, mat: THREE.Material, bands: Band[]): void {
  const to = length + 320;
  for (let z = -60; z < to; z += CHUNK) {
    const attrs: Record<string, number[]> = { position: [], normal: [], uv: [], color: [] };
    const index: number[] = [];
    for (const [xs, y, c] of bands)
      for (const s of [1, -1]) {
        const at = attrs.position.length / 3;
        const g = C.strip(
          z,
          Math.min(z + CHUNK, to),
          s > 0 ? xs : [...xs].reverse().map((x) => -x),
          (x) => groundLift(x) + y,
          (_x, zz) => c(zz),
        );
        for (const name in attrs) for (const v of g.getAttribute(name).array) attrs[name].push(v);
        for (const i of (g.index as THREE.BufferAttribute).array) index.push(at + i);
      }
    const g = C.keep(new THREE.BufferGeometry());
    for (const name in attrs)
      g.setAttribute(name, new THREE.Float32BufferAttribute(attrs[name], name === 'uv' ? 2 : 3));
    g.setIndex(index);
    C.add(new THREE.Mesh(g, mat));
  }
}
