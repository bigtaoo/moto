// Where a sound is, left to right: T08 (§3.3.124). Until then everything played dead centre. A rival's
// engine, a slap, a scrape or a crash is placed by where it is seen: the bearing from the race camera, so
// something at the screen's left edge sounds from the left, and a rival coming up from behind the camera
// (off screen) is already heard on its side. Never hard over to one side (MAX): on a phone speaker or one
// earbud, a sound panned all the way out would be half gone.
//
// The race camera is handed over each frame by the engine bed (`listen`), which gets it from the director;
// before the first race frame, or outside a race, everything is centred.

import { Vector3, type Camera, type Object3D } from 'three';

export const MAX_PAN = 0.8;
/** The sine of the bearing that already counts as the side: about 35 degrees off the camera's axis. */
const EDGE = 0.57;
/** A lateral gap (m) that counts as the side, for a sound placed by road position rather than by a body. */
const SIDE_M = 6;

let cam: Camera | null = null;
const v = new Vector3();

const clampPan = (p: number) => Math.max(-MAX_PAN, Math.min(MAX_PAN, p));

/** The camera sounds are heard from; null: centred. */
export function listen(c: Camera | null): void {
  cam = c;
}

/** -MAX_PAN (left) .. MAX_PAN (right) for something drawn at `o`'s position. */
export function panOf(o: Object3D | undefined): number {
  if (!cam || !o) return 0;
  o.getWorldPosition(v).applyMatrix4(cam.matrixWorldInverse);
  const d = Math.hypot(v.x, v.z);
  return d < 0.5 ? 0 : clampPan((MAX_PAN * v.x) / (d * EDGE));
}

/** The same for a sound placed by how far it is to the side of the player on the road, `dx` metres. */
export const panSide = (dx: number): number => clampPan((MAX_PAN * dx) / SIDE_M);
