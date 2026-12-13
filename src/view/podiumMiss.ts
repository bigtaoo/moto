// T10 (§3.3.126): the beat for a cup race the player finished off the podium. The first three stand on their
// blocks as usual (podium.ts); the player's dummy lies on the floor in front of them, ride and all, thrashing
// in a tantrum, until a stage hook comes in from the side, catches it round the neck and drags it off. Under
// a second, and skipped like the podium. Not for a calm player (overScreens.ts never opens it then).

import * as THREE from 'three';
import type { RiderView } from './rider';
import { rbox } from './rider';
import { Kit, cached, kitMaterial } from './toon';
import { sfx } from './audio';

/** How long the beat runs before the results come up (the podium's own is PODIUM_S). */
export const MISS_S = 0.9;
/** Where the dummy lies: on its side in front of the blocks, head to the right, below the winner's block. */
const AT = { x: -0.75, y: 0.36, z: 1.55 };
/** The hook's crook drops over the neck: this far along the body from its feet, and this high. */
const NECK = { x: 1.45, y: 0.5 };
/** The pounding's beats, the hook's way in, and the yank. */
const POUND = 0.17;
const IN = { from: 0.28, to: 0.48 };
const OFF = 5.5;

/** A vaudeville hook: a long pole off to the right with a crook hanging from its end, the crook's centre at 0. */
const hookGeo = () =>
  cached('podium-hook', () => {
    const r = 0.2;
    return new Kit(0.03)
      .add(rbox(4.4, 0.075, 0.075, 0.03), 0x8a5a2e, { at: [r + 2.2, 0, 0] })
      .add(new THREE.TorusGeometry(r, 0.038, 6, 14, Math.PI), 0x8a5a2e, {})
      .add(rbox(0.076, 0.16, 0.076, 0.03), 0x8a5a2e, { at: [-r, -0.08, 0] })
      .build();
  });

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
const easeIn = (t: number) => t * t;

export class PodiumMiss {
  readonly group = new THREE.Group();
  private readonly hook = new THREE.Mesh(hookGeo(), kitMaterial());
  private beat = -1;
  private yanked = false;

  constructor(private readonly v: RiderView) {
    v.root.position.set(AT.x, AT.y, AT.z);
    v.root.rotation.set(0, 0, -Math.PI / 2);
    this.hook.position.set(AT.x + NECK.x + OFF, NECK.y, AT.z);
    this.group.add(v.root, this.hook);
  }

  /** `t`: seconds since the beat began. */
  frame(t: number, dt: number): void {
    const v = this.v;
    // the huff: thumps on the floor, squashed by each, until the hook has it
    const beat = Math.floor(t / POUND);
    if (beat !== this.beat && t < IN.to) {
      this.beat = beat;
      v.hit(beat % 2 ? 1 : -1);
      sfx.thunk(beat === 0);
    }
    // the hook slides in from the wings and drops its crook over the neck
    const kIn = easeOut(Math.min(1, Math.max(0, (t - IN.from) / (IN.to - IN.from))));
    let x = AT.x + (1 - kIn) * OFF;
    // then off it goes along the floor, dragged by the neck, bumping as it goes
    if (t >= IN.to) {
      if (!this.yanked) {
        this.yanked = true;
        sfx.whoosh();
      }
      const u = (t - IN.to) / (MISS_S - IN.to);
      x = AT.x + easeIn(Math.min(1, u)) * OFF;
      v.root.position.x = x;
      v.root.position.y = AT.y + Math.abs(Math.sin(u * 14)) * 0.08;
    }
    this.hook.position.x = x + NECK.x;
    v.update(dt, 0, 0);
  }
}
