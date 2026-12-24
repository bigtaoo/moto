// What a rider is made of: the ride, the legs, the torso with the head and the two arms, merged into one skinned
// geometry. Split out of rider.ts (G17), which poses it.

import * as THREE from 'three';
import { INK_W, JOINT, ball, rbox, rod } from './rider';
import { FORE, UPPER } from './riderArm';
import { buildRide } from './rides';
import { Kit, rigidParts, shared } from './toon';

/**
 * The rider as one skinned geometry, bones: ride, legs, torso, left and right upper arm, left and right
 * forearm. `reach`: bounding radius about BODY_C.
 */
export interface Parts {
  skin: THREE.BufferGeometry;
  reach: number;
  torsoY: number;
}
export const BODY_C = new THREE.Vector3(0, 0.9, 0);
const partsBuilt = new Map<string, Parts>();

/**
 * A rider's merged meshes, built once per ride and colours and kept across races (see `shared` in
 * toon.ts): the outlines make building them the dearest part of starting a race.
 */
export function riderParts(vehicle: number, body: number, ride: number, mark: number): Parts {
  const key = `${vehicle}:${body}:${ride}:${mark}`;
  const done = partsBuilt.get(key);
  if (done) return done;
  const { kit: sc, seat, flat } = buildRide(vehicle, ride);

  // legs and pelvis: standing on the deck, or sitting with the thighs forward and the shins down
  // (or straight out: the bed)
  const legs = new Kit(INK_W);
  let torsoY: number;
  if (seat === null) {
    for (const x of [-0.11, 0.11]) {
      legs
        .add(rod(0.08, 0.44), body, { at: [x, 0.88, -0.08], rot: [Math.PI / 2, 0, 0] })
        .add(rod(0.07, 0.42), body, { at: [x, 0.45, -0.04], rot: [Math.PI / 2, 0, 0] })
        .add(ball(0.072), JOINT, { at: [x, 0.66, -0.03], ink: false })
        .add(rbox(0.15, 0.1, 0.28, 0.04), JOINT, { at: [x, 0.28, 0] });
    }
    legs.add(rbox(0.4, 0.22, 0.27), ride, { at: [0, 1.1, -0.08] });
    torsoY = 1.18;
  } else {
    const kn = seat + 0.03;
    for (const x of [-0.12, 0.12]) {
      legs
        .add(rod(0.08, 0.44), body, { at: [x, seat + 0.04, 0.12] })
        .add(ball(0.072), JOINT, { at: [x, kn, 0.34], ink: false })
        .add(
          rod(0.07, 0.42),
          body,
          flat ? { at: [x, kn, 0.55] } : { at: [x, kn - 0.2, 0.38], rot: [Math.PI / 2 - 0.12, 0, 0] },
        )
        .add(
          rbox(0.15, 0.1, 0.28, 0.04),
          JOINT,
          flat ? { at: [x, kn + 0.05, 0.8], rot: [-1.4, 0, x] } : { at: [x, kn - 0.42, 0.46] },
        );
    }
    legs.add(rbox(0.4, 0.22, 0.27), ride, { at: [0, seat + 0.08, -0.08] });
    torsoY = seat + 0.16;
  }

  // torso, neck and head, in the torso pivot's frame
  const top = new Kit(INK_W)
    .add(rbox(0.46, 0.54, 0.29, 0.09), body, { at: [0, 0.27, 0] })
    .add(rbox(0.48, 0.06, 0.31, 0.02), JOINT, { at: [0, 0.06, 0], ink: false })
    .add(new THREE.CylinderGeometry(0.055, 0.065, 0.14, 8), JOINT, { at: [0, 0.59, 0], ink: false })
    .add(ball(0.175, 12), body, { at: [0, 0.76, 0.01], scale: [0.95, 1.06, 1] })
    .decal(0.085, mark, { at: [0, 0.34, 0.151] })
    .decal(0.085, mark, { at: [0, 0.34, -0.151], rot: [0, Math.PI, 0] });
  for (const s of [-1, 1]) top.decal(0.06, mark, { at: [s * 0.172, 0.77, 0.01], rot: [0, (s * Math.PI) / 2, 0] });

  // one arm in two pieces, both sides use them: the upper arm in its shoulder's frame, the forearm and
  // fist in its elbow's (riderArm.ts bends the elbow)
  const upper = new Kit(INK_W)
    .add(ball(0.075), JOINT, { ink: false })
    .add(rod(0.06, UPPER), body, { at: [0, 0, UPPER / 2] });
  const fore = new Kit(INK_W)
    .add(ball(0.062), JOINT, { ink: false })
    .add(rod(0.055, FORE - 0.02), body, { at: [0, 0, (FORE - 0.02) / 2] })
    .add(ball(0.078), JOINT, { at: [0, 0, FORE] });

  const rideG = sc.build();
  const upperG = upper.build();
  const foreG = fore.build();
  if (!rideG.boundingSphere) rideG.computeBoundingSphere();
  const rs = rideG.boundingSphere ?? new THREE.Sphere();
  const p = {
    skin: shared(rigidParts([rideG, legs.build(), top.build(), upperG, upperG, foreG, foreG])),
    reach: Math.max(2.2, rs.center.distanceTo(BODY_C) + rs.radius),
    torsoY,
  };
  partsBuilt.set(key, p);
  return p;
}
