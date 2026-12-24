// The look of a car coming the wrong way (G18b, licence class SS's rule, src/sim/wrongWay.ts): its headlights
// flashing with their light on the road in front of it, a warning triangle blinking over its roof, and the horn once
// it is near. The car itself is one of the road's own, painted red (view/props.ts).

import * as THREE from 'three';
import type { World } from '../../sim/world';
import { sfx } from '../audio';
import { ball, cyl } from '../markShapes';
import { mine } from '../me';
import { place } from '../road';
import { Kit, cached } from '../toon';

/** How far ahead its lights are drawn, and the horn heard, m. */
const SEEN = 190;
const HEARD = 85;
/** As many as can be about at once (WRONG.most ahead, the ones gone by behind). */
const MAX = 4;

/** Front +z, on the car's own ground: two lamps, two beams on the road, the triangle's edge and its bar. */
const lights = () =>
  cached('wronglights', () => {
    const k = new Kit(0);
    for (const s of [-1, 1]) k.add(ball(0.3, 8, 6), 0xfffbe0, { at: [s * 0.6, 0.86, 2.15], scale: [1, 1, 0.5] });
    return k.build();
  });
const beam = () =>
  cached('wrongbeam', () => {
    const g = new THREE.BufferGeometry();
    // each a long wedge, bright at the lamp and nothing at its end
    const pos: number[] = [];
    const col: number[] = [];
    for (const s of [-1, 1]) {
      const p = [
        [s * 0.35, 2.3, 1],
        [s * 0.85, 2.3, 1],
        [s * 2.1, 15, 0],
        [s * 0.1, 15, 0],
      ];
      for (const i of s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
        pos.push(p[i][0], 0.06, p[i][1]);
        col.push(p[i][2], p[i][2] * 0.93, p[i][2] * 0.62);
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  });
const sign = () =>
  cached('wrongsign', () => {
    // a warning triangle, both faces: red edge, white middle, a dark bar and its dot
    const k = new Kit(0);
    const tri = (r: number) => cyl(r, r, 0.12, 3).rotateX(Math.PI / 2);
    k.add(tri(0.86), 0xe02a1c, { at: [0, 3.2, -0.2] });
    k.add(tri(0.56).scale(1, 1, 1.2), 0xfffaf0, { at: [0, 3.2, -0.2] });
    k.add(cyl(0.085, 0.05, 0.34, 6).scale(1, 1, 1.4), 0x22222a, { at: [0, 3.28, -0.2] });
    return k.add(cyl(0.07, 0.07, 0.16, 7).rotateX(Math.PI / 2), 0x22222a, { at: [0, 2.99, -0.2] }).build();
  });

/** One race's: call `update` every frame. */
export class WrongLook {
  readonly group = new THREE.Group();
  private readonly pool: { root: THREE.Group; on: THREE.Mesh[] }[] = [];
  /** The cars that have sounded their horn. */
  private readonly heard = new Set<number>();
  private t = 0;

  constructor() {
    const lit = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const glow = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < MAX; i++) {
      const root = new THREE.Group();
      const on = [new THREE.Mesh(lights(), lit), new THREE.Mesh(beam(), glow)];
      root.add(...on, new THREE.Mesh(sign(), lit));
      root.visible = false;
      this.pool.push({ root, on });
      this.group.add(root);
    }
  }

  update(w: World, dt: number, alpha: number): void {
    this.t += dt;
    const me = mine(w);
    // two quick flashes and a rest
    const beat = (this.t * 2.2) % 1;
    const flash = beat < 0.18 || (beat > 0.32 && beat < 0.5);
    let i = 0;
    for (const c of w.cars) {
      const d = c.z - me.z;
      if (!c.wrong || d < -12 || d > SEEN || i >= MAX) continue;
      const p = this.pool[i++];
      p.root.visible = true;
      place(p.root, c.x, 0, c.pz + (c.z - c.pz) * alpha, Math.PI);
      for (const m of p.on) m.visible = flash;
      if (d < HEARD && !this.heard.has(c.id)) {
        this.heard.add(c.id);
        sfx.ui('toot', 0.7, 0.62);
      }
    }
    for (; i < MAX; i++) this.pool[i].root.visible = false;
  }
}
