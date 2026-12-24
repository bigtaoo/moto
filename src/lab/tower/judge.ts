// G19: whether a floor's condition is met. It reads what the race tells everybody (src/sim/types.ts SimEvent) and the
// totals at its end, and changes nothing; the race on the screen and the bot's (scripts/grow/towerClear.ts) feed the
// same counter.

import type { SimEvent } from '../../sim/types';
import type { World } from '../../sim/world';
import type { Floor } from './floors';
import { FALLS } from './table';

export interface Tally {
  /** Riders put down by a blow, and by a shove into something. */
  kos: number;
  shoves: number;
  bats: number;
  cones: number;
  near: number;
  jumps: number;
  /** The longest chain. */
  chain: number;
  /** Times the buggy came for the player, and times it got what it came for. */
  warned: number;
  fined: number;
  boss: number;
  falls: number;
  /** A cone is in the air: the next blow of the player's is it landing. */
  flying: boolean;
}

export const newTally = (): Tally => ({
  kos: 0,
  shoves: 0,
  bats: 0,
  cones: 0,
  near: 0,
  jumps: 0,
  chain: 0,
  warned: 0,
  fined: 0,
  boss: 0,
  falls: 0,
  flying: false,
});

/** One event of the race, in the order they come. */
export function note(t: Tally, e: SimEvent, w: World): void {
  const me = w.player.id;
  switch (e.type) {
    case 'throw':
      if (e.rider === me) t.flying = e.to >= 0;
      break;
    case 'hit':
      if (e.from !== me) break;
      if (t.flying) t.cones++;
      else if (e.ko && w.player.weapon === 'bat') t.bats++;
      t.flying = false;
      if (e.ko) t.kos++;
      break;
    case 'shove':
      if (e.from === me) t.shoves++;
      break;
    case 'nearMiss':
      t.near++;
      break;
    case 'jump':
      if (e.rider === me) t.jumps++;
      break;
    case 'combo':
      t.chain = Math.max(t.chain, e.n);
      break;
    case 'patrolWarn':
      t.warned++;
      break;
    case 'patrolLetGo':
    case 'patrolTicket':
      t.fined++;
      break;
    case 'boss':
      t.boss++;
      break;
    case 'crash':
      if (e.rider === me) t.falls++;
      break;
  }
}

/** How far the condition is: what the race's pill counts, up to `f.want`. For a floor of falls, the falls. */
export function sofar(f: Floor, t: Tally, place: number): number {
  switch (f.kind) {
    case 'cone':
      return t.cones;
    case 'bat':
      return t.bats;
    case 'down':
    case 'bats':
      return t.kos + t.shoves;
    case 'push':
      return t.shoves;
    case 'near':
      return t.near;
    case 'jump':
      return t.jumps;
    case 'chain':
      return t.chain;
    case 'shake':
      return Math.max(0, t.warned - t.fined);
    case 'boss':
      return t.boss;
    case 'steady':
      return t.falls;
    default:
      return place;
  }
}

/** At most this many, not at least: falls and places. */
export const under = (f: Floor): boolean => f.kind === 'steady' || f.kind === 'heads' || f.kind === 'first';

export interface Verdict {
  /** The condition, and the place it takes besides. */
  met: boolean;
  placed: boolean;
  falls: number;
  downs: number;
  /** The stars as bits: 1 cleared, 2 few falls, 4 enough riders down. None without the first. */
  stars: number;
}

/** The flag is out. */
export function judge(f: Floor, t: Tally, place: number): Verdict {
  const n = sofar(f, t, place);
  const met = under(f) ? n <= f.want : n >= f.want;
  const placed = place >= 1 && place <= f.place;
  const downs = t.kos + t.shoves;
  const stars = met && placed ? 1 | (t.falls <= FALLS ? 2 : 0) | (downs >= f.downs ? 4 : 0) : 0;
  return { met, placed, falls: t.falls, downs, stars };
}
