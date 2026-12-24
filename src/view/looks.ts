// What each rival wears (§3.3.108): one piece per rival, sized to change its silhouette, so the seven
// tell apart with the name tags hidden. Every piece is code-built and vertex-coloured, as the hats are.
// Lazy (src/view/rivalsLoad.ts): a race built before the chunk lands has its rivals bare.
//
// A head piece goes on through dress(), as a hat: it rides the head's wobble spring and tumbles with the
// ragdoll. Its frame is the hat's -- y = 0 the crown of the head, the head's centre at y = -0.17, front +z.
// A body piece goes on through wear(), in the torso's frame: the head's centre at (0, 0.76, 0),
// the shoulders at (+-0.27, 0.46), the back at z = -0.15.

import * as THREE from 'three';
import { rbox, ball } from './rider';
import type { RiderView } from './rider';
import type { RaceView } from './scene';
import type { World } from '../sim/world';
import type { Save } from '../meta';
import { hired } from '../names';
import { twinName, wingOf } from '../lab/crew/record';
import type { Ragdoll } from './ragdoll';
import { Kit, cached, kitMaterial } from './toon';

const cyl = (r1: number, r2: number, h: number, n = 12) => new THREE.CylinderGeometry(r1, r2, h, n);

export type Look = 'pads' | 'antenna' | 'bandage' | 'backpack' | 'bubble' | 'pipes' | 'scarf';

/** Each rival's look, in C.ROSTER order (the habit it goes with in src/sim/traits.ts TRAIT_OF). */
export const LOOK_OF: readonly Look[] = [
  'pads', // Bumper, the cutter: shoulder pads, for shouldering into the player's lane
  'antenna', // Wobbles, the weaver: a springy antenna that never stops wagging
  'bandage', // Dent, the grudge: a bandaged head -- it remembers who did that
  'backpack', // Sticker, the drafter: a backpack covered in stickers, the one you see from behind
  'bubble', // Nugget, the flincher: a huge round helmet, for a rider who'd rather not be hit at all
  'pipes', // Torque, the launcher: twin exhaust stacks over its shoulders
  'scarf', // Crumple, the scavenger: a long scarf trailing behind
];

/** The pieces worn on the head: `spring` ones as a hat, on its wobble; the rest sit still on the head. */
const ON_HEAD: Partial<Record<Look, { spring: boolean }>> = {
  antenna: { spring: true },
  bandage: { spring: false },
  bubble: { spring: false },
};

function build(look: Look): THREE.BufferGeometry {
  const k = new Kit(0.018);
  switch (look) {
    case 'pads':
      for (const s of [-1, 1])
        k.add(ball(0.17, 12).scale(1.05, 0.62, 1.15), 0xd23c3c, {
          at: [s * 0.31, 0.53, -0.01],
        }).add(rbox(0.05, 0.03, 0.3, 0.012), 0xf6f6f0, {
          at: [s * 0.31, 0.63, -0.01],
          ink: false,
        });
      break;
    case 'antenna':
      k.add(cyl(0.035, 0.05, 0.05), 0x34343c, { at: [0, 0, 0] })
        .add(cyl(0.012, 0.012, 0.34, 6), 0x34343c, {
          at: [0, 0.19, 0],
          ink: false,
        })
        .add(ball(0.07, 12), 0xff5fb0, { at: [0, 0.39, 0] });
      for (let i = 0; i < 3; i++)
        k.add(new THREE.TorusGeometry(0.03, 0.009, 4, 10).rotateX(Math.PI / 2), 0x34343c, {
          at: [0, 0.09 + i * 0.05, 0],
          ink: false,
        });
      break;
    case 'bandage':
      k.add(new THREE.TorusGeometry(0.178, 0.04, 6, 18).rotateX(Math.PI / 2), 0xf6f2e6, {
        at: [0, -0.12, 0],
        rot: [0.25, 0, 0.12],
      })
        .add(rbox(0.12, 0.08, 0.06, 0.02), 0xf6f2e6, {
          at: [-0.05, -0.04, -0.17],
          rot: [0.4, 0, 0.5],
        })
        .add(rbox(0.11, 0.035, 0.02, 0.008), 0xe8b088, {
          at: [0.09, -0.17, 0.15],
          rot: [0, 0.5, 0.7],
          ink: false,
        })
        .add(rbox(0.11, 0.035, 0.02, 0.008), 0xe8b088, {
          at: [0.09, -0.17, 0.15],
          rot: [0, 0.5, -0.7],
          ink: false,
        });
      break;
    case 'backpack':
      k.add(rbox(0.38, 0.42, 0.2, 0.06), 0x6b3fa0, { at: [0, 0.38, -0.25] })
        .add(rbox(0.3, 0.14, 0.06, 0.03), 0x553088, { at: [0, 0.26, -0.37] })
        .add(rbox(0.09, 0.09, 0.01, 0.01), 0xf4d23c, {
          at: [-0.09, 0.48, -0.355],
          rot: [0, 0, 0.3],
          ink: false,
        })
        .add(cyl(0.05, 0.05, 0.01, 12).rotateX(Math.PI / 2), 0x5fd0ff, {
          at: [0.1, 0.45, -0.355],
          ink: false,
        })
        .add(rbox(0.1, 0.06, 0.01, 0.01), 0xff5fb0, {
          at: [0.02, 0.34, -0.355],
          rot: [0, 0, -0.2],
          ink: false,
        })
        .add(rbox(0.07, 0.07, 0.01, 0.01), 0x9ad07a, {
          at: [-0.11, 0.31, -0.355],
          rot: [0, 0, 0.8],
          ink: false,
        });
      break;
    case 'bubble':
      k.add(ball(0.28, 16), 0x18a39a, { at: [0, -0.15, -0.01] })
        .add(ball(0.2, 14).scale(1.1, 0.55, 0.62), 0x1d2a30, {
          at: [0, -0.2, 0.16],
          ink: false,
        })
        .add(rbox(0.05, 0.05, 0.42, 0.02), 0xf6f6f0, {
          at: [0, 0.12, -0.03],
          rot: [0.15, 0, 0],
          ink: false,
        });
      break;
    case 'pipes':
      for (const s of [-1, 1])
        k.add(cyl(0.06, 0.055, 0.6), 0xc8ccd4, {
          at: [s * 0.15, 0.6, -0.26],
          rot: [-0.35, 0, s * 0.12],
        }).add(new THREE.ConeGeometry(0.075, 0.14, 10).rotateX(Math.PI), 0xff8a1e, {
          at: [s * 0.19, 0.93, -0.37],
          rot: [-0.35, 0, s * 0.12],
        });
      k.add(rbox(0.36, 0.1, 0.1, 0.03), 0xe0b020, { at: [0, 0.34, -0.2] });
      break;
    case 'scarf': {
      k.add(new THREE.TorusGeometry(0.13, 0.05, 6, 14).rotateX(Math.PI / 2), 0xf4d23c, { at: [0, 0.6, 0] });
      // the tail, in stripes, streaming back off the shoulder and dipping as it goes
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        k.add(rbox(0.13, 0.025, 0.16, 0.01), i % 2 ? 0xd23c3c : 0xf4d23c, {
          at: [0.12 + Math.sin(t * 5) * 0.06, 0.58 - t * 0.2, -0.16 - i * 0.15],
          rot: [0.25, Math.sin(t * 5) * 0.3, 0],
        });
      }
      break;
    }
  }
  return k.build();
}

const mesh = (look: Look) =>
  new THREE.Mesh(
    cached(`look:${look}`, () => build(look)),
    kitMaterial(),
  );

/** A piece in the torso's frame; `head`: on the head like a hat (`scale`: the head's), off the spring. */
function wear(rv: RiderView, o: THREE.Object3D, head = false, scale = 1): void {
  if (head) {
    const g = new THREE.Group();
    g.position.set(0, 0.76, 0.01);
    g.scale.setScalar(scale);
    o.position.y = 0.17;
    g.add(o);
    o = g;
  }
  rv.torso.add(o);
}

/**
 * Puts rival `i`'s look (1-based, C.ROSTER order) on its rider and, for a head piece, on its ragdoll too,
 * so a helmet stays on through the tumble. Call after dress(). A boss keeps its crown, so it goes without
 * a head piece. `scale`: the head's size, as given to dress() (the big-heads week).
 */
export function dressRival(rv: RiderView, rag: Ragdoll, i: number, boss: boolean, scale = 1): void {
  const look = LOOK_OF[i - 1];
  if (!look) return;
  const head = ON_HEAD[look];
  if (!head) {
    wear(rv, mesh(look));
    return;
  }
  if (boss) return;
  if (head.spring) rv.dress(mesh(look));
  else wear(rv, mesh(look), true, scale);
  rag.dress(mesh(look));
}

/** The strokes of the bib's 2 on a board of 1 by 1: [x, y, wide, high], as someone behind it reads them. */
const TWO: readonly (readonly [number, number, number, number])[] = [
  [0, 0.4, 0.62, 0.18],
  [0.24, 0.2, 0.18, 0.42],
  [0, 0, 0.62, 0.18],
  [-0.24, -0.2, 0.18, 0.42],
  [0, -0.4, 0.62, 0.18],
];

/** The crew's bib: a white board on the back, over whatever is worn there, and one on the chest. `two`: with a
 *  big 2 on it, for a rival's twin. */
function bib(z: number, two: boolean): THREE.BufferGeometry {
  const k = new Kit(0.016);
  for (const [at, side, size] of [
    [z, -1, 0.34],
    [0.17, 1, 0.24],
  ] as const) {
    k.add(rbox(size, size, 0.03, 0.02), 0xfbfaf4, { at: [0, 0.38, at] });
    // seen from behind, the reader's right is the rider's own right: -x
    if (two)
      for (const [x, y, wide, high] of TWO)
        k.add(rbox(wide * size * 0.8, high * size * 0.8, 0.012, 0.004), 0x1c5c56, {
          at: [x * size * 0.8 * side, 0.38 + y * size * 0.8, at + side * 0.018],
          ink: false,
        });
    // a stripe of the crew's teal under the number, or across Mate's empty board
    else k.add(rbox(size * 0.8, size * 0.2, 0.012, 0.004), 0x2f8f83, { at: [0, 0.38, at + side * 0.018], ink: false });
  }
  return k.build();
}

/** How far back a look's own pack or pipes reach, for the board to hang behind it. */
const BACK: Partial<Record<Look, number>> = { backpack: -0.43, pipes: -0.34 };

/**
 * G13: the hired teammate as the crew has him (`save.lab.crew.wing`): in Mate's teal and the crew's bib, and if
 * he is a rival's twin, with that rival's own piece on and a name that is not the rival's. Call before the
 * name tags are made; every race resets the name, whoever rides in it.
 */
export function crewOn(view: RaceView, w: World, save: Save): void {
  const id = wingOf(save);
  hired.name = twinName(id);
  const i = w.riders.findIndex((r) => r.ally);
  if (i < 0) return;
  const rv = view.riders[i];
  if (id) dressRival(rv, view.ragdolls[i], id, false, w.mutator === 'bigheads' ? 1.8 : 1);
  const z = (id && BACK[LOOK_OF[id - 1]]) || -0.17;
  wear(
    rv,
    new THREE.Mesh(
      cached(`bib:${z}:${id > 0}`, () => bib(z, id > 0)),
      kitMaterial(),
    ),
  );
}
