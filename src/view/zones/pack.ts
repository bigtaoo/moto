// What a road that comes with a licence class (G18a) brings along: its landmarks, what stands between them, the
// cars on it and the look of its own hazard. Types only: each road's is a chunk of its own (harbour.ts to track.ts),
// fetched by packs.ts, so a player who never gets there never pays for it. Until one is here its road is drawn
// with its colours, the common props and stand-ins for the hazards.

import type * as THREE from 'three';
import type { Chunks } from '../chunks';
import type { Env, PackMark } from '../env';
import type { Rule } from '../landmarks';
import type { Rig } from '../moverModels';
import type { OwnCars } from '../props';

/** One race, as a pack's dressing sees it. */
export interface Dress {
  env: Env;
  seed: number;
  length: number;
  /** The quality tier. */
  tier: number;
  /** Is the ground round sim (x, z), `r` across, clear of the landmarks, the trails and the gates? */
  free(x: number, z: number, r: number): boolean;
  /** Something stood upright on the ground at sim (x, z), `y` over it, `yaw` round from facing up the road. */
  stand(x: number, z: number, y: number, yaw: number): THREE.Matrix4;
}

export interface ZonePack extends OwnCars {
  rules: Partial<Record<PackMark, Rule>>;
  models: Partial<Record<PackMark, () => THREE.BufferGeometry>>;
  /** The parts that shine, drawn unlit. */
  glow?: Partial<Record<PackMark, () => THREE.BufferGeometry>>;
  /** The parts that move. */
  rigs?: Partial<Record<PackMark, Rig>>;
  /**
   * What crosses the road here, on y = 0, front +z. G18b: some come in parts (0 when there is one): the baggage
   * train's tug and its carts (1), the sled, its rails with a lamp each side (1) and the lamps lit (2).
   */
  hazard(part?: number): THREE.BufferGeometry;
  /** Which side a rule's `side: 1` is on in this race: +1 or -1. */
  side?(seed: number): 1 | -1;
  /** Ground no landmark of the common kinds may stand on. */
  off?(x: number, r: number, seed: number): boolean;
  /** Ground no tree grows on. */
  bare(x: number, seed: number): boolean;
  /** Puts what stands between the landmarks along the course. */
  dress(C: Chunks, d: Dress): void;
}
