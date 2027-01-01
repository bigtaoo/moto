// The flame behind every ride (§3.3.282): how fast it can go, worn where the rider behind it can read it. The
// player asked for it -- a rival who came past looked like the rubber band until you could see that it had the
// faster ride. One ruler for the player and everyone else, by the ride's top speed and nothing else: the faster, the
// longer the flame, and the hotter its colour: red, orange, yellow, ice, blue, violet, pink.
//
// One instanced mesh draws all of them, so a race pays one draw call. Lazy with the rivals' chunk (./gear); the
// garage's stand (./showcase) lights the same one behind the player's ride.

import * as THREE from 'three';
import { MOTION } from './motion';
import { cached } from './toon';

/** Each step starts at this top speed, m/s (the scooter new from the shop is 28.6), and the colour it burns. */
export const FLAMES: readonly { from: number; color: number }[] = [
  { from: 0, color: 0xff5a1a },
  { from: 30, color: 0xff9a1a },
  { from: 34, color: 0xffd21e },
  { from: 38, color: 0x8fe8ff },
  { from: 42, color: 0x1fa8ff },
  { from: 46, color: 0x3a56ff },
  { from: 52, color: 0x9a3dff },
  { from: 58, color: 0xff2f9e },
];

/** The step a ride of `top` m/s burns at. */
export function flameOf(top: number): number {
  let i = FLAMES.length - 1;
  while (i > 0 && top < FLAMES[i].from) i--;
  return i;
}

/** Metres of flame at full speed: 0.6 at a new scooter's 28 m/s, 2 from 60 up. */
export const flameLen = (top: number): number => 0.6 + 1.4 * Math.min(1, Math.max(0, (top - 28) / 32));

/** What a rider has to be for its flame: the scene's RiderView. */
interface Ridden {
  readonly root: THREE.Object3D;
}

/** An outer cone in the step's colour and a pale heart, a metre long, from z = 0 back. */
const flameGeo = () =>
  cached('exhaust', () => {
    const at: number[] = [];
    const col: number[] = [];
    const cone = (r: number, len: number, z: number, light: number, up = 0) => {
      const N = 7;
      const p = (i: number) => [Math.cos((i / N) * Math.PI * 2) * r, Math.sin((i / N) * Math.PI * 2) * r];
      for (let i = 0; i < N; i++) {
        const [ax, ay] = p(i);
        const [bx, by] = p(i + 1);
        // out to its widest a fifth of the way back, then to a point
        at.push(0, up, z, bx, by + up, z - len * 0.2, ax, ay + up, z - len * 0.2);
        at.push(ax, ay + up, z - len * 0.2, bx, by + up, z - len * 0.2, 0, up, z - len);
        for (let k = 0; k < 6; k++) col.push(light, light, light);
      }
    };
    cone(1, 1, 0, 1);
    // over 1 on purpose: the step's own colour, burnt towards white. High in the flame, as the camera is above it
    cone(0.6, 0.62, -0.04, 4, 0.55);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  });

/** Where a ride's tail is, in the rider's own frame: the middle of the last hand's breadth of its model. */
const tails = new WeakMap<THREE.BufferGeometry, THREE.Vector3>();
function tailOf(g: THREE.BufferGeometry): THREE.Vector3 {
  let t = tails.get(g);
  if (t) return t;
  const p = g.attributes.position;
  const bone = g.attributes.skinIndex;
  let z = 0;
  // part 0 is the ride (./riderParts); a flag or a sail up top is not its tail
  const ride = (i: number) => (!bone || bone.getX(i) === 0) && p.getY(i) < 0.75 && Math.abs(p.getX(i)) < 0.45;
  for (let i = 0; i < p.count; i++) if (ride(i)) z = Math.min(z, p.getZ(i));
  let y = 0;
  let n = 0;
  for (let i = 0; i < p.count; i++)
    if (ride(i) && p.getZ(i) < z + 0.08) {
      y += p.getY(i);
      n++;
    }
  tails.set(g, (t = new THREE.Vector3(0, Math.max(0.24, n ? y / n : 0), z + 0.05)));
  return t;
}

const m = new THREE.Matrix4();
const size = new THREE.Vector3();
const flat = new THREE.Quaternion();
const tint = new THREE.Color();

export class Exhaust {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private t = 0;

  constructor(max: number) {
    this.mesh = new THREE.InstancedMesh(
      flameGeo(),
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      max,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, tint.set(0xffffff)); // the colours are there from the first draw: no second shader
  }

  begin(dt: number): void {
    this.t += dt;
    this.n = 0;
  }

  /** The flame of `r`, whose ride tops out at `top`, going at `speed`. */
  add(r: Ridden, top: number, speed: number, seed: number): void {
    if (!r.root.visible || this.n >= this.mesh.instanceMatrix.count) return;
    const skin = r.root.children.find((c) => (c as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh | undefined;
    if (!skin) return;
    // a rider drawn see-through (./sight) must not leave its flame in the way
    const solid = (skin.material as THREE.Material).opacity;
    const flick = MOTION.calm ? 1 : 1 + 0.1 * Math.sin(this.t * 31 + seed * 2.1) + 0.06 * Math.sin(this.t * 57 + seed);
    const k = (0.5 + 0.5 * Math.min(1.2, speed / top)) * flick;
    const wide = (0.13 + 0.012 * flameOf(top)) * solid;
    size.set(wide, wide, flameLen(top) * k * solid);
    r.root.updateMatrix();
    this.mesh.setMatrixAt(this.n, m.compose(tailOf(skin.geometry), flat, size).premultiply(r.root.matrix));
    this.mesh.setColorAt(this.n, tint.set(FLAMES[flameOf(top)].color));
    this.n++;
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
