// The scenery chunk (S07, 3.3.102-103): the sky, the weather and the landmarks, fetched while the save loads
// (sceneryLoad.ts) so they cost the first screen nothing. If it never arrives, the races run under the plain
// fog-coloured sky they always had, without weather or landmarks.

import type { Road } from '../sim/road';
import type { Env } from './env';
import { Landmarks, plan } from './landmarks';
import { Sky } from './sky';
import type { Stage } from './stage';
import { WeatherPool } from './weather';
import { festive } from './xmas';

export { santa, xmasRace } from './xmas';

/** Puts the sky and the weather up on the stage, for every race and the launch from now on. */
export function install(stage: Stage): void {
  const sky = new Sky();
  const weather = new WeatherPool();
  stage.scene.add(sky.mesh, weather.mesh);
  stage.sky = sky;
  stage.weather = weather;
  festive();
}

/** One race's landmarks and crash-test props, laid out (not yet built: see Landmarks.build). */
export function landmarks(env: Env, seed: number, length: number, road: Road, tier: number): Landmarks {
  return new Landmarks(plan(env, seed, length, road), tier);
}
