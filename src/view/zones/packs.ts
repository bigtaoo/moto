// Fetches the roads' packs (pack.ts), the rain's (wet.ts) and the wrong-way cars' (wrong.ts), and puts what they bring where the landmarks look
// it up. A chunk of its own that the scenery fetches: a player in the first class never needs it.

import * as THREE from 'three';
import type { Division } from '../../sim/ladder';
import type { Road } from '../../sim/road';
import { load } from '../../lazy';
import { BUILD, GLOW } from '../landmarkModels';
import { type Beside, RULES, type Spot, nearTrail } from '../landmarks';
import { RIGS } from '../moverModels';
import { toWorld, yawAt } from '../road';
import { groundAt } from '../track';
import { KINDS } from '../weather';
import type { Dress, ZonePack } from './pack';

type Zone = Division['env'];
type Wet = typeof import('./wet');
type Wrong = typeof import('./wrong');

const here = new Map<Zone, ZonePack>();
let water: Wet | null = null;
let against: Wrong | null = null;
const coming = new Set<string>();

/** The road's pack, once it is here (the first five roads have none). */
export const pack = (zone: Zone): ZonePack | undefined => here.get(zone);
/** The rain's look, once it is here. */
export const wet = (): Wet | null => water;
/** The look of the cars coming the wrong way (G18b), once it is here. */
export const wrong = (): Wrong | null => against;

/** Puts a pack's landmarks among the others. */
export function admit(zone: Zone, p: ZonePack): void {
  here.set(zone, p);
  Object.assign(RULES, p.rules);
  Object.assign(BUILD, p.models);
  Object.assign(GLOW, p.glow);
  Object.assign(RIGS, p.rigs);
}

const o = new THREE.Object3D();

/** What a pack puts along one race's course round its landmarks (`all`). */
export function dressing(p: ZonePack, all: Spot[], d: Omit<Dress, 'free' | 'stand'>, road: Road): Beside {
  const free = (x: number, z: number, r: number) =>
    !all.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + r) ** 2) && !nearTrail(road, d.length, x, z, r);
  const stand = (x: number, z: number, y: number, yaw: number) => {
    toWorld(x, 0, z, o.position);
    o.position.y = groundAt(x, z) + y;
    o.rotation.set(0, yawAt(z) + yaw, 0);
    o.updateMatrix();
    return o.matrix.clone();
  };
  return {
    dark: d.env.time === 'dusk' || d.env.time === 'night',
    dress: (C) => p.dress(C, { ...d, free, stand }),
    bare: (x) => p.bare(x, d.seed),
  };
}

/** Fetches `imp` once; a fetch that failed is tried again on the next call. */
async function once<T>(what: string, imp: () => Promise<T>, got: (m: T) => void): Promise<void> {
  if (coming.has(what)) return;
  coming.add(what);
  const m = await load(what, imp, { loud: false });
  if (m) got(m);
  else coming.delete(what);
}

/** Fetches what licence class `cls` races on: the harbour and the rain from C, the car park from B; G18b: the
 *  airfield from A, the funfair from S, the proving ground and the wrong-way cars from SS. */
export async function loadPacks(cls: number): Promise<void> {
  const jobs: Promise<void>[] = [];
  if (cls >= 1)
    jobs.push(
      once(
        'harbour',
        () => import('./harbour'),
        (m) => admit('harbour', m.harbour),
      ),
      once(
        'wet',
        () => import('./wet'),
        (m) => {
          water = m;
          KINDS.rain = m.RAIN;
        },
      ),
    );
  if (cls >= 2)
    jobs.push(
      once(
        'lot',
        () => import('./lot'),
        (m) => admit('lot', m.lot),
      ),
    );
  if (cls >= 3)
    jobs.push(
      once(
        'airport',
        () => import('./airport'),
        (m) => admit('airport', m.airport),
      ),
    );
  if (cls >= 4)
    jobs.push(
      once(
        'park',
        () => import('./park'),
        (m) => admit('park', m.park),
      ),
    );
  if (cls >= 5)
    jobs.push(
      once(
        'track',
        () => import('./track'),
        (m) => admit('track', m.track),
      ),
      once(
        'wrong',
        () => import('./wrong'),
        (m) => {
          against = m;
        },
      ),
    );
  await Promise.all(jobs);
}
