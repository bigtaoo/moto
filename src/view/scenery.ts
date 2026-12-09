// The scenery chunk (S07, 3.3.102): the sky and the landmarks, fetched while the save loads (sceneryLoad.ts)
// so they cost the first screen nothing. If it never arrives, the races run under the plain fog-coloured sky
// they always had, without landmarks.

import type { Road } from '../sim/road';
import type { Env } from './env';
import { Landmarks, plan } from './landmarks';
import { Sky } from './sky';
import type { Stage } from './stage';

/** Puts the sky up on the stage, for every race and the launch from now on. */
export function install(stage: Stage): void {
  const sky = new Sky();
  stage.scene.add(sky.mesh);
  stage.sky = sky;
}

/** One race's landmarks, laid out (not yet built: see Landmarks.build). Null where the zone has none. */
export function landmarks(env: Env, seed: number, length: number, road: Road, tier: number): Landmarks | null {
  return env.marks.length ? new Landmarks(plan(env, seed, length, road, tier)) : null;
}
