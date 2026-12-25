// What a race costs to run (§3.6), at the game's own prices (§3.3.220; it was a guess, 12% of what the race paid):
// a weapon brought along, the dents beaten out, and a tune-up for the race that settles a cup. What a player buys
// of these is still a habit this file supposes; what it costs is not. Left out: the insurance and the bribe, which
// come back in fines about what they cost (scripts/pitValue.ts), the sponsor's stake, which is a bet, and the show.

import { CUP_RACES } from '../../src/cup';
import { parseSave, type Save } from '../../src/meta';
import { armOpen, CARRY, carryPrice } from '../../src/shop';
import type { WeaponKind } from '../../src/sim/config';
import { dent, repairPrice, tunePrice } from '../../src/tune';

export interface Cell {
  cls: number;
  tier: number;
  div: number;
  plus: number;
}
interface Bill {
  weapon: number;
  /** Beating out the dents of one knock-off, before the game rounds the bill. */
  dent: number;
  tune: number;
}

const bills = new Map<string, Bill>();
const KINDS = Object.keys(CARRY) as WeaponKind[];
const TUNED = ['top', 'steer', 'hp'] as const;

function bill(at: Cell): Bill {
  const key = `${at.cls},${at.tier},${at.div},${at.plus}`;
  const was = bills.get(key);
  if (was) return was;
  const save: Save = { ...parseSave(null), reborn: at.cls, tier: at.tier, div: at.div, endless: at.plus };
  const arms = KINDS.filter((k) => armOpen(save, k)).map((k) => carryPrice(save, k));
  dent(save, 1);
  const wear = save.wear;
  save.wear = 1;
  const now = {
    weapon: arms.reduce((a, b) => a + b, 0) / arms.length,
    dent: repairPrice(save) * wear,
    tune: Math.min(...TUNED.map((k) => tunePrice(save, k))),
  };
  bills.set(key, now);
  return now;
}

/** One race of a career's cup, `race` of it from 0 (-1: an exam or a skipped cup, a cup in itself), the player knocked
 *  off `downs` times: any weapon as good as another, one level of the cheapest line for the last race. */
export function upkeep(at: Cell, race: number, downs: number): number {
  const b = bill(at);
  return b.weapon + b.dent * downs + (race < 0 || race === CUP_RACES - 1 ? b.tune : 0);
}
