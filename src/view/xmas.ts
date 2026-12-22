// Christmas (§3.3.174): from 20 December to 6 January by the player's own clock, every bare head gets a
// Santa hat that flies off first when its rider falls, and string lights run along the crash barriers. The
// title card snows (style.title.css, under body.xmas). It lives in the scenery chunk, fetched while the save
// loads, so the first screen pays only the calls into it; a race built before it lands goes without.

import * as THREE from 'three';
import type { Road } from '../sim/road';
import { MORE_HATS, makeHat } from './hats';
import type { Ragdoll } from './ragdoll';
import { ball } from './rider';
import { heightAt, toWorld } from './road';
import { BARRIER_X, barrierOpen } from './track';

/** Is it the season? `?xmas=1` or `?xmas=0` in the address forces it either way. */
export function season(d: Date, q: string): boolean {
  const f = /[?&]xmas=([01])/.exec(q);
  if (f) return f[1] === '1';
  const m = d.getMonth();
  const day = d.getDate();
  return (m === 11 && day >= 20) || (m === 0 && day <= 6);
}

/**
 * The rivals whose own look sits on the head (looks.ts ON_HEAD: Wobbles' antenna, Puff's bubble) keep it
 * bare; Dent's bandage is a wrap the hat sits over. xmas.test.ts holds this to looks.ts.
 */
export const BARE = [2, 5];

let on = false;

/** Does rider i wear a Santa hat (bare-headed so far; `rival`: dressed by looks.ts)? */
export const santa = (i: number, rival: boolean): boolean => on && !(rival && BARE.includes(i));

/** Puts the season on, from scenery.ts install: the hat into the wardrobe and the class on the page. */
export function festive(): void {
  on = season(new Date(), location.search);
  document.body.classList.toggle('xmas', on);
  if (on)
    MORE_HATS.set('santa', (k) => {
      // a red cone tipped back, its white bobble behind the head, on a white fur band
      k.add(new THREE.ConeGeometry(0.14, 0.34, 12).translate(0, 0.17, 0), 0xd8262c, {
        at: [0, -0.02, 0],
        rot: [-0.7, 0, 0],
      })
        .add(new THREE.TorusGeometry(0.13, 0.04, 5, 14), 0xf6f4ee, { rot: [1.571, 0, 0] })
        .add(ball(0.05), 0xf6f4ee, { at: [0, 0.24, -0.2] });
    });
}

/** This race's Christmas, or null out of season. */
export const xmasRace = (R: Road, length: number, rags: readonly Ragdoll[]): Xmas | null =>
  on ? new Xmas(R, length, rags) : null;

/** A Santa hat on a ragdoll's head, and where it is when it is off. */
interface Pop {
  rd: Ragdoll;
  hat: THREE.Object3D;
  head: THREE.Object3D;
  /** On the road this frame and the last, so the head's own speed is known. */
  seen: boolean;
  fly: boolean;
  at: THREE.Vector3;
  v: THREE.Vector3;
}

const BULB = [0xff3b30, 0x34c759, 0xffd23c, 0x3b8bff];
const p = new THREE.Vector3();

/** One race's Christmas: the hats that come off and the barrier lights. */
export class Xmas {
  readonly group = new THREE.Group();
  private readonly pops: Pop[] = [];
  private readonly bulbs: THREE.MeshBasicMaterial[] = [];
  private t = 0;

  constructor(R: Road, length: number, rags: readonly Ragdoll[]) {
    const geo = (makeHat('santa') as THREE.Mesh | null)?.geometry;
    for (const rd of rags) {
      const hat = geo && rd.group.getObjectByProperty('geometry', geo);
      if (hat?.parent)
        this.pops.push({
          rd,
          hat,
          head: hat.parent,
          seen: false,
          fly: false,
          at: new THREE.Vector3(),
          v: new THREE.Vector3(),
        });
    }
    // two bulbs on the top of every 5 m of barrier, both sides (track.ts barriers)
    const at: THREE.Vector3[][] = [[], []];
    for (let z = 0, j = 0; z < length; z += 2.5)
      for (const s of [-1, 1])
        if (!barrierOpen(R, s, z - (z % 5)))
          at[j++ & 1].push(toWorld(s * BARRIER_X, 0.8, z + 1.25, new THREE.Vector3()));
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    at.forEach((list, h) => {
      const mat = new THREE.MeshBasicMaterial();
      const mesh = new THREE.InstancedMesh(ball(0.1, 6), mat, list.length);
      list.forEach((v, i) => {
        mesh.setMatrixAt(i, m.makeTranslation(v));
        mesh.setColorAt(i, c.setHex(BULB[(i * 2 + h) % 4]));
      });
      this.bulbs.push(mat);
      this.group.add(mesh);
    });
  }

  update(dt: number): void {
    // the two strings twinkle in turn
    this.t += dt;
    const on = Math.floor(this.t * 1.6) & 1;
    this.bulbs.forEach((b, h) => b.color.setScalar(h === on ? 1 : 0.4));
    for (const o of this.pops) {
      const { rd, hat, v } = o;
      if (!rd.active) {
        // back up: the hat back on the ragdoll's head for its next fall (the rider wears its own copy)
        if (o.fly) {
          o.head.add(hat);
          hat.position.set(0, 0.17, 0);
          hat.rotation.set(0, 0, 0);
        }
        o.seen = o.fly = false;
        continue;
      }
      if (o.fly) {
        // tossed up off the head, it flutters: the air holds it back and it tumbles till it lands
        v.multiplyScalar(1 - dt * 1.5).y -= 13 * dt;
        hat.position.addScaledVector(v, dt);
        const g = heightAt(hat.position.z) + 0.08;
        if (hat.position.y > g) hat.rotation.x += dt * 9;
        else {
          hat.position.y = g;
          hat.rotation.set(1.4, hat.rotation.y, 0);
          v.set(0, 0, 0);
        }
        continue;
      }
      hat.getWorldPosition(p);
      // the first frame the head has moved since the fall began (a knock-out's hitstop holds it still a
      // moment): its speed is known, and the hat leaves it, upward
      if (o.seen && dt > 0 && p.distanceToSquared(o.at) > 1e-4) {
        v.subVectors(p, o.at).divideScalar(Math.max(dt, 1e-3));
        v.y += 4;
        this.group.attach(hat);
        o.fly = true;
      }
      o.at.copy(p);
      o.seen = true;
    }
  }
}
