// The scenery chunk (S07, 3.3.102-103): the sky, the weather and the landmarks, fetched while the save loads
// (sceneryLoad.ts) so they cost the first screen nothing. If it never arrives, the races run under the plain
// fog-coloured sky they always had, without weather or landmarks.

import type { Road } from '../sim/road';
import type { Env } from './env';
import { Landmarks, plan } from './landmarks';
import type { Zone } from '../sim/bend';
import { load } from '../lazy';
import { Sky } from './sky';
import type { Stage } from './stage';
import { WeatherPool } from './weather';
import { festive } from './xmas';

export { santa, xmasRace } from './xmas';

/** What the licence classes' own roads and the rain bring (G18a), once a player has got that far. */
export let roads: typeof import('./zones/packs') | null = null;
export async function loadPacks(cls: number): Promise<void> {
  roads = await load('packs', () => import('./zones/packs'), { loud: false });
  await roads?.loadPacks(cls);
}

/** The later roads' looks and night's lamps (roadLate.ts), fetched as soon as the sky is up. */
export let late: typeof import('./roadLate') | null = null;
/** That fetch: a race built before it lands has no lamps all race long, so an old save's boot waits for it. */
export let lateReady: Promise<void> = Promise.resolve();

/** Puts the sky and the weather up on the stage, for every race and the launch from now on. */
export function install(stage: Stage): void {
  const sky = new Sky();
  const weather = new WeatherPool();
  stage.scene.add(sky.mesh, weather.mesh);
  stage.sky = sky;
  stage.weather = weather;
  festive();
  lateReady = load('roadLate', () => import('./roadLate'), { loud: false }).then((m) => {
    late = m;
  });
}

/** One race's landmarks and crash-test props, laid out (not yet built: see Landmarks.build). */
export function landmarks(zone: Zone, env: Env, seed: number, length: number, road: Road, tier: number): Landmarks {
  const p = roads?.pack(zone);
  const all = plan(env, seed, length, road, p);
  return new Landmarks(all, tier, p && roads?.dressing(p, all, { env, seed, length, tier }, road));
}
