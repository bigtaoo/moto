// Fetches the scenery chunk (scenery.ts: the sky and the landmarks, S07) and holds it once it is here. In the
// first-screen bundle, so it is kept to this.

import { load } from '../lazy';
import { loadLate } from '../i18n/late';
import type { Stage } from './stage';

type Scenery = typeof import('./scenery');
let mod: Scenery | null = null;
/** The fetch on its way, if one is. */
let wait: Promise<void> | null = null;
let stage: Stage | null = null;

/**
 * The scenery module, or null until it has loaded. A fetch that failed is tried again here, so a race built
 * now goes without and the next one has it (as Director.lazy retries a screen on the next tap).
 */
export const scenery = (): Scenery | null => {
  if (!mod && !wait && stage) void loadScenery(stage);
  return mod;
};

/** Starts the fetch and puts the sky up when it lands; never rejects (a failure is counted and the game goes on). */
export function loadScenery(on: Stage): Promise<void> {
  stage = on;
  wait ??= load('scenery', () => import('./scenery'), { loud: false }).then((m) => {
    if (!m) return void (wait = null);
    mod = m;
    m.install(on);
  });
  return wait;
}

/** What a save that has raced needs besides, once the scenery itself is here: the later looks (./roadLate) and the
 *  roads of licence class `cls` (G18a: ./zones/packs). Never rejects. */
export const loadRoads = async (cls: number, races = 1): Promise<void> => {
  if (!races) return;
  await wait;
  await Promise.all([mod?.lateReady, cls && mod?.loadPacks(cls), cls && loadLate()]); // §3.3.213: and its name
};
