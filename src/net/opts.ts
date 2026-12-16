// T16 (§3.3.141): a multiplayer race's world, made the same on every client from what the relay's `start`
// says and nothing else -- no save, no ladder, no grudges: every human on the same bike at the same level
// (WorldOpts.even), in the seed's own race.

import type { RaceStart } from '../../server/mpProtocol';
import type { WorldOpts } from '../sim/types';

export function netOpts(s: Pick<RaceStart, 'seed' | 'humans'>, length?: number): WorldOpts {
  const o: WorldOpts = {
    seed: s.seed,
    upgrades: { top: 0, steer: 0, hp: 0 },
    div: 1,
    tier: 1,
    vehicle: 0,
    seats: s.humans.slice(1).map(() => ({})),
    even: true,
  };
  if (length !== undefined) o.length = length;
  return o;
}
