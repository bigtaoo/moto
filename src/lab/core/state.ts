// G01: the lab's part of the save. `save.lab` holds one record per department; each checks its own where it
// is read (like `col`, `mon` and `live`), so a field that came in broken costs that field and nothing else.
// The shared record is here: the races run before the lab existed, and the three materials.

import type { Save } from '../../meta';
import type { DeptId } from './dept';

/** Whose cards: a ride, a weapon or a crew mate, by its number (`r0`, `w3`, `m1`). */
export type CardId = `${'r' | 'w' | 'm'}${number}`;

/** The three boxes of the test bay (design §5.2). */
export type BoxKind = 'paper' | 'iron' | 'safe';
export const BOX_KINDS: readonly BoxKind[] = ['paper', 'iron', 'safe'];

export interface Core {
  /** Races run up to the moment the save became v7; 0 for a career begun since. Never changes. */
  played: number;
  /** Crash data. */
  data: number;
  /** Cards not spent yet. */
  cards: Partial<Record<CardId, number>>;
  /** Gear won and not in the backpack yet, a whole number each (G11 says what is in it). */
  gear: number[];
  /** Boxes given and not taken in by the test bay yet (G05). */
  boxes: Partial<Record<BoxKind, number>>;
}

/** `readonly` all the way: everybody but the wallet reads. */
export interface CoreView {
  readonly played: number;
  readonly data: number;
  readonly cards: Readonly<Partial<Record<CardId, number>>>;
  readonly gear: readonly number[];
  readonly boxes: Readonly<Partial<Record<BoxKind, number>>>;
}

const CARD = /^[rwm]\d{1,2}$/;
/** Past any number the game can count to; a save that says more is broken. */
const MOST = 1e9;

type Rec = Record<string, unknown>;
export const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
/** A count as a save may hold it: whole, at least 0, believable. Null: it is not one. */
export const count = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MOST ? Math.floor(v) : null;

/** The records already checked this session. */
const checked = new WeakSet<object>();

/** The shared record, checked the first time it is read. Only src/lab/core/wallet.ts may call this one:
 *  what it gives back can be written to (src/lab/writes.test.ts). */
export function coreForWallet(save: Save): Core {
  const was = save.lab.core;
  if (isRec(was) && checked.has(was)) return was as unknown as Core;
  const r = isRec(was) ? was : {};
  const cards: Core['cards'] = {};
  for (const [id, v] of Object.entries(isRec(r.cards) ? r.cards : {})) {
    const n = count(v);
    if (n && CARD.test(id)) cards[id as CardId] = n;
  }
  const boxes: Core['boxes'] = {};
  for (const k of BOX_KINDS) {
    const n = count(isRec(r.boxes) ? r.boxes[k] : 0);
    if (n) boxes[k] = n;
  }
  const core: Core = {
    ...r, // a newer build's own fields stay
    // gone or broken: every race on record, so an old career is paid for them rather than for none
    played: count(r.played) ?? save.played,
    data: count(r.data) ?? 0,
    cards,
    gear: (Array.isArray(r.gear) ? r.gear : []).filter((g): g is number => Number.isSafeInteger(g) && g >= 0),
    boxes,
  };
  checked.add(core);
  save.lab.core = core;
  return core;
}

/** The shared record, to read. */
export const coreOf = (save: Save): CoreView => coreForWallet(save);

/** Whether `id` has a record in the save. */
export const hasPart = (save: Save, id: DeptId): boolean => isRec(save.lab[id]);

/** A department's own record, made empty if there is none. Its fields are whatever the save held: check
 *  each where you read it. */
export function part(save: Save, id: Exclude<DeptId, 'core'>): Record<string, unknown> {
  const was = save.lab[id];
  if (isRec(was)) return was;
  const made: Rec = {};
  save.lab[id] = made;
  return made;
}
