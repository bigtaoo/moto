// G05: the test bay's part of the save. Each field is checked every time it is read: one that came in broken is
// back at its start, and the others stand.

import type { Save } from '../../meta';
import { WEAPON, type WeaponKind } from '../../sim/config';
import { isCard } from '../core/cards';
import { price } from '../core/price';
import { BOX_KINDS, type BoxKind, type CardId, count, isRec, part } from '../core/state';
import { unpack } from '../gear/piece';
import { CARDS, CARDS_WAS, CASH, DATA, EVERY, GEAR } from './table';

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

/** What the research adds to a crate's cards at most: the business line's last layer, one card
 *  (src/lab/research/tree.ts, `boxCards`). */
const EXTRA = 1;

/** One thing out of a crate of `kind`, with no more in it than ./draw.ts can put there, or could before X05. */
function thing(v: unknown, save: Save, kind: BoxKind): Thing | null {
  if (!isRec(v)) return null;
  const size = CARDS[kind] / CARDS.paper;
  const most = (x: unknown, top: number): number | null => {
    const n = count(x);
    return n === null ? null : Math.min(n, top);
  };
  const [cash, data] = [most(v.cash, price(save, CASH * size)), most(v.data, DATA * size)];
  if (cash === null || data === null) return null;
  // cards and gear are all there is in theirs
  if (v.is === 'cards') {
    const n = most(v.n, Math.max(CARDS[kind], CARDS_WAS[kind]) + EXTRA);
    return n && isCard(v.id) ? { is: 'cards', cash: 0, data: 0, id: v.id, n } : null;
  }
  if (v.is === 'gear') {
    const n = most(v.n, GEAR[kind]);
    return n && unpack(v.g) ? { is: 'gear', cash: 0, data: 0, g: v.g as number, n } : null;
  }
  if (v.is === 'cash') return { is: 'cash', cash, data: 0 };
  if (v.is === 'data') return { is: 'data', cash: 0, data };
  return v.is === 'mix' ? { is: 'mix', cash, data } : null;
}

function out(v: unknown, save: Save): Out | null {
  if (!isRec(v) || !Array.isArray(v.things) || v.things.length !== 3) return null;
  const kind = BOX_KINDS.find((k) => k === v.kind);
  if (!kind) return null;
  const things = v.things.map((t) => thing(t, save, kind)).filter((t): t is Thing => t !== null);
  return things.length === 3 ? { kind, things } : null;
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
  b.out = out(p.out, save);
  if (b.out && !b.have[b.out.kind]) b.out = null;
  return b;
}
