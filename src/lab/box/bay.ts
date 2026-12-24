// G05: the test bay's part of the save. Each field is checked every time it is read: one that came in broken is
// back at its start, and the others stand.

import type { Save } from '../../meta';
import { WEAPON, type WeaponKind } from '../../sim/config';
import { VEHICLES } from '../../sim/ladder';
import { BOX_KINDS, type BoxKind, type CardId, count, isRec, part } from '../core/state';
import { CREW } from '../crew/table';
import { unpack } from '../gear/piece';
import { EVERY, GEAR } from './table';

/** The weapons by their card's number (`w0` is the pan). */
export const WEAPONS = Object.keys(WEAPON) as WeaponKind[];

/** One of the three things in a crate. */
export interface Thing {
  is: 'cards' | 'cash' | 'data' | 'mix' | 'gear';
  cash: number;
  data: number;
  /** Whose cards, and how many. */
  id?: CardId;
  n?: number;
  /** G12: the piece of gear, as src/lab/gear/piece.ts packs it; `n` alike. */
  g?: number;
}

/** The crate on the bench: opened, nothing taken yet. It is kept as it was first seen. */
export interface Out {
  kind: BoxKind;
  things: Thing[];
}

export interface Bay {
  /** Below 1e9. With `no` it decides everything a crate holds (./draw.ts). */
  seed: number;
  /** Crates emptied so far: the next one's number. */
  no: number;
  /** Crates waiting, the one on the bench among them. */
  have: Record<BoxKind, number>;
  /** Full races towards the next cardboard one. */
  toward: number;
  /** Cardboard ones in a row without cards for the ride in use. */
  dry: number;
  /** Titles at the last race settled: one more now is a title just won. */
  titles: number;
  /** `save.played` when the bay opened: the race that opened it brought the first crate and counts for nothing
   *  more. -1 once a race has been settled. */
  since: number;
  /** The weapon in the player's hand at the last flag. */
  arm: WeaponKind | null;
  out: Out | null;
}

/** How many there are of what a card can be for. */
const OF: Record<string, number> = { r: VEHICLES.length, w: WEAPONS.length, m: CREW.length };
const isCard = (v: unknown): v is CardId =>
  typeof v === 'string' && /^[rwm](0|[1-9]\d?)$/.test(v) && Number(v.slice(1)) < OF[v[0]];
const MOST_ALIKE = Math.max(...Object.values(GEAR));

function thing(v: unknown): Thing | null {
  if (!isRec(v)) return null;
  const [cash, data, n] = [count(v.cash), count(v.data), count(v.n)];
  if (cash === null || data === null) return null;
  if (v.is === 'cards') return n && isCard(v.id) ? { is: 'cards', cash, data, id: v.id, n } : null;
  if (v.is === 'gear')
    return n && n <= MOST_ALIKE && unpack(v.g) ? { is: 'gear', cash, data, g: v.g as number, n } : null;
  return v.is === 'cash' || v.is === 'data' || v.is === 'mix' ? { is: v.is, cash, data } : null;
}

function out(v: unknown): Out | null {
  if (!isRec(v) || !Array.isArray(v.things) || v.things.length !== 3) return null;
  const things = v.things.map(thing).filter((t): t is Thing => t !== null);
  const kind = BOX_KINDS.find((k) => k === v.kind);
  return kind && things.length === 3 ? { kind, things } : null;
}

export const newSeed = (): number => Math.floor(Math.random() * 1e9);

/** Makes the part if there is none, so ask `hasPart` first where `Rules.first` may not have run. */
export function bayOf(save: Save): Bay {
  const p = part(save, 'box');
  const have = isRec(p.have) ? p.have : {};
  p.seed = count(p.seed) ?? newSeed();
  p.no = count(p.no) ?? 0;
  p.have = Object.fromEntries(BOX_KINDS.map((k) => [k, count(have[k]) ?? 0]));
  p.toward = typeof p.toward === 'number' && p.toward >= 0 && p.toward < EVERY ? p.toward : 0;
  p.dry = count(p.dry) ?? 0;
  p.titles = count(p.titles) ?? save.titles;
  p.since = count(p.since) ?? -1;
  p.arm = WEAPONS.find((k) => k === p.arm) ?? null;
  const b = p as unknown as Bay;
  b.out = out(p.out);
  if (b.out && !b.have[b.out.kind]) b.out = null;
  return b;
}
