// The lights a car on the road shows when it is about to do something (3.3.284): an indicator on both corners of
// the side it is moving over to, lit three seconds before it goes (src/sim/traffic.ts), and brake lights. The
// player said cars that suddenly turned kept hitting them, and nothing on the road used to say so. They are blocks
// of plain bright colour over the painted lamps, day and night, one draw for the lot and none while nobody shows any.
import * as THREE from 'three';
import type { Car } from '../sim/types';
import { place } from './road';

const AMBER = 0xffb000;
const RED = 0xff2a1a;
/** Ticks an indicator is on for, and then off: one and a half blinks a second. */
const BLINK = 10;
/** Past this many metres a light grows with the distance, up to `most` times, so it can still be read. */
const FAR = { from: 22, most: 3 };

/** Where a shape's nose and tail are, in metres along it. */
const ends = new WeakMap<THREE.BufferGeometry, [number, number]>();
function endsOf(g: THREE.BufferGeometry): [number, number] {
  let e = ends.get(g);
  if (e) return e;
  const p = g.attributes.position;
  let [lo, hi] = [0, 0];
  // the lamps' own height and corners: a spare wheel in the middle is not its tail
  for (let i = 0; i < p.count; i++)
    if (Math.abs(p.getX(i)) > 0.45 && p.getY(i) > 0.5 && p.getY(i) < 1.1) {
      lo = Math.min(lo, p.getZ(i));
      hi = Math.max(hi, p.getZ(i));
    }
  ends.set(g, (e = [lo, hi]));
  return e;
}

/** Is a car's indicator lit at this tick (the first blink starts as soon as it is switched on)? */
export const blinking = (c: Car, tick: number): boolean =>
  !!c.turn && ((c.turnT ?? 0) > 0 ? Math.floor(((c.turnT as number) - 1) / BLINK) : Math.floor(tick / BLINK)) % 2 === 0;

const o = new THREE.Object3D();
const at = new THREE.Matrix4();
const tint = new THREE.Color();

export class CarLights {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;

  constructor(cars: number) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), cars * 6);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.setColorAt(0, tint.set(0xffffff)); // the colours are there from the first draw: no second shader
  }

  begin(): void {
    this.n = 0;
  }

  /** Car `c`, drawn as `geo` at sim z `z`, `far` metres from the player, at sim tick `tick`. */
  car(c: Car, geo: THREE.BufferGeometry, z: number, far: number, tick: number): void {
    const lit = blinking(c, tick);
    if (!lit && !c.brake) return;
    const back = c.speed < 0;
    place(o, c.x, 0, z, back ? Math.PI : 0);
    o.updateMatrix();
    const [tail, nose] = endsOf(geo);
    const k = Math.min(FAR.most, Math.max(1, far / FAR.from));
    if (c.brake) for (const x of [-0.56, 0.56]) this.block(x, 0.82, tail - 0.04, 0.5, 0.24, k, RED);
    if (!lit) return;
    // `turn` is along the sim's x, which the scene draws the other way round (./road toWorld)
    const side = (back ? 1 : -1) * Math.sign(c.turn as number);
    this.block(side * 0.78, 1.0, tail - 0.06, 0.34, 0.34, k, AMBER);
    this.block(side * 0.78, 1.0, nose + 0.06, 0.34, 0.34, k, AMBER);
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private block(x: number, y: number, z: number, w: number, h: number, k: number, color: number): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    at.makeScale(w * k, h * k, 0.12);
    at.setPosition(x, y, z);
    this.mesh.setMatrixAt(this.n, at.premultiply(o.matrix));
    this.mesh.setColorAt(this.n++, tint.set(color));
  }
}
