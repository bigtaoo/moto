// What the road looks like past a new player's first cup (§3.3.200): the desert's tumbleweed, the coast's hydrant
// and its spray, and night's lamps. A chunk of its own that the scenery fetches once it is up, so the first
// screen does not carry it; until it is here a night race has no lamps and a cow stands in for the rest.

import * as THREE from 'three';
import { HAZARD as H } from '../sim/fun';
import { ball } from './rider';
import { Kit, cached } from './toon';

export { NightGlow } from './nightGlow';

const T = (1 + Math.sqrt(5)) / 2;
const ICO_V = [
  -1,
  T,
  0,
  1,
  T,
  0,
  -1,
  -T,
  0,
  1,
  -T,
  0,
  0,
  -1,
  T,
  0,
  1,
  T,
  0,
  -1,
  -T,
  0,
  1,
  -T,
  T,
  0,
  -1,
  T,
  0,
  1,
  -T,
  0,
  -1,
  -T,
  0,
  1,
];
const ICO_F = [
  0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3,
  2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
];
/**
 * A flat-shaded icosahedron of radius `r`. T02 (3.3.118): built by hand because three's IcosahedronGeometry
 * brings PolyhedronGeometry with it, about 1 kB of the first screen for this one tumbleweed core.
 */
function ico(r: number): THREE.BufferGeometry {
  const k = r / Math.sqrt(1 + T * T);
  const pos = new Float32Array(ICO_F.length * 3);
  ICO_F.forEach((v, i) => {
    for (let a = 0; a < 3; a++) pos[i * 3 + a] = ICO_V[v * 3 + a] * k;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** A tumbleweed: a loose ball of twigs, on y = 0. */
export function weedGeo(): THREE.BufferGeometry {
  return cached('weed', () => {
    const k = new Kit(0.02);
    const r = H.weed.r;
    k.add(ico(r * 0.8), 0xb08a52, { at: [0, 0, 0] });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      k.add(new THREE.TorusGeometry(r * 0.85, 0.025, 4, 10), i % 2 ? 0x9a7444 : 0xc49a5c, {
        rot: [a, a * 1.7, 0],
        ink: false,
      });
    }
    return k.build();
  });
}

/** A red fire hydrant, on y = 0. */
export function hydrantGeo(): THREE.BufferGeometry {
  return cached('hydrant', () =>
    new Kit(0.025)
      .add(new THREE.CylinderGeometry(0.2, 0.24, 0.7, 12), 0xd8322a, { at: [0, 0.35, 0] })
      .add(ball(0.2, 12), 0xd8322a, { at: [0, 0.72, 0] })
      .add(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 8).rotateZ(Math.PI / 2), 0xb0241e, { at: [0, 0.52, 0] })
      .add(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), 0xb0241e, { at: [0, 0.04, 0] })
      .build(),
  );
}

/** The spray: a cone from the hydrant's nozzle out across the road, +x along it. */
export function sprayGeo(): THREE.BufferGeometry {
  return cached('spray', () =>
    new THREE.ConeGeometry(0.9, H.hydrant.reach, 10, 1, true)
      .translate(0, -H.hydrant.reach / 2, 0)
      .rotateZ(Math.PI / 2),
  );
}
