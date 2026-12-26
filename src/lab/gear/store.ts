// G11: the gear store's part of the save: what is worn, what is in the backpack or waits outside it, and the six
// slots' levels. The backpack is the front of one list, oldest first, and what waits is the rest of it: a piece that
// leaves lets the next one in, and merging reaches all of them. Each field is checked every time it is read: a broken
// piece costs itself and nothing else.

import type { Save } from '../../meta';
import { gearSlots } from '../archive/levels';
import { classOf } from '../core/price';
import { count, hasPart, part } from '../core/state';
import { takeGear } from '../core/wallet';
import { fused, pack, type Piece, type Rng, unpack } from './piece';
import { BAG, BEST, LEVELS, LEVELS_WAS, MERGE, SLOTS, TOP_LEVEL, TOP_LEVEL_WAS, WAITING } from './table';

export interface Store {
  /** By slot; not counted in the backpack. */
  worn: (number | null)[];
  /** Oldest first; those past `roomOf` wait. */
  bag: number[];
  /** By slot; no higher than the licence class lets a slot go (`LEVELS`), or did when it was bought (`LEVELS_WAS`). */
  lv: number[];
  /** How many levels a slot had when `lv` was written: none said, a hundred (§3.3.212). */
  top: number;
}

const pieces = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n) => unpack(n) !== null) : []);

/** Makes the part if there is none, so ask `hasPart` first where `Rules.first` may not have run. */
export function storeOf(save: Save): Store {
  const p = part(save, 'gear');
  const [worn, lv] = [p.worn, p.lv].map((v) => (Array.isArray(v) ? (v as unknown[]) : []));
  p.worn = SLOTS.map((_, i) => (unpack(worn[i])?.slot === i ? worn[i] : null));
  p.bag = pieces(p.bag);
  const times = p.top === TOP_LEVEL ? 1 : TOP_LEVEL / TOP_LEVEL_WAS;
  const cls = classOf(save);
  p.lv = SLOTS.map((_, i) => Math.min(Math.max(LEVELS[cls], LEVELS_WAS[cls]), (count(lv[i]) ?? 0) * times));
  p.top = TOP_LEVEL;
  return p as unknown as Store;
}

/** What is worn, by slot. */
export const wornOf = (s: Store): (Piece | null)[] => s.worn.map(unpack);

/** The slot whose best piece, worn or not, is the poorest, an empty one before a common piece; the first of several.
 *  Undefined while the gear store is not open. */
export function barestSlot(save: Save): number | undefined {
  if (!hasPart(save, 'gear')) return undefined;
  const s = storeOf(save);
  const has = wornOf(s).map((p) => p?.q ?? -1);
  // what lies in the backpack counts: else two pieces given at once would both be for the same slot (§3.3.220)
  for (const p of s.bag.map(unpack)) if (p) has[p.slot] = Math.max(has[p.slot], p.q);
  return has.indexOf(Math.min(...has));
}

/** Pieces the backpack takes. */
export const roomOf = (save: Save): number => BAG + gearSlots(save);

/** Won and not in the backpack: there was no room. */
export const waitingOf = (save: Save): number => Math.max(0, storeOf(save).bag.length - roomOf(save));

/** Three alike in what waits become one, oldest first, until none are left: it can wait for good and the save stays
 *  small. Nothing is lost by it. */
function squeeze(list: readonly number[], rng: Rng): number[] {
  let out = list.map((n) => unpack(n) as Piece);
  for (let q = 0; q < BEST; q++)
    for (let slot = 0; slot < SLOTS.length; slot++) {
      let same = out.filter((p) => p.q === q && p.slot === slot);
      while (same.length >= MERGE) {
        const used = same.slice(0, MERGE);
        out = out.flatMap((p) => (p === used[0] ? [fused(p, rng)] : used.includes(p) ? [] : [p]));
        same = same.slice(MERGE);
      }
    }
  return out.map(pack);
}

/** Bring in all the ledger holds. Whether anything came. */
export function collect(save: Save, rng: Rng = Math.random): boolean {
  const s = storeOf(save);
  const came = takeGear(save);
  const all = [...s.bag, ...pieces(came)];
  const room = roomOf(save);
  s.bag = all.length > room + WAITING ? [...all.slice(0, room), ...squeeze(all.slice(room), rng)] : all;
  return came.length > 0;
}
