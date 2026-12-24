// G01: the ledger. Every dollar, card, box, piece of gear and point of crash data the lab hands out or takes goes
// through here, with where it came from; nothing else under src/lab or src/view/lab writes `save.cash` or the
// materials (src/lab/writes.test.ts looks). Cash is the only one of the four a shop takes; the materials
// cannot be bought with one another or sold (docs/不做清单.md).
//
// Each source goes to telemetry as one `wallet` event per batch: what a department moved within one go of the
// script (a settlement, a tap) is summed first, so a box of five things is one event.
//
// Nothing here stores the save: whoever settles or answers the tap does, once.

import { MOST_CASH, type Save } from '../../meta';
import { event } from '../../funnel';
import type { DeptId } from './dept';
import { BOX_KINDS, coreForWallet, type BoxKind, type CardId } from './state';

/** An amount of any of the four: a price or a reward. */
export interface Purse {
  cash?: number;
  data?: number;
  cards?: Partial<Record<CardId, number>>;
  gear?: readonly number[];
  /** Boxes, unopened: any department may give one, the test bay takes them in (`takeBoxes`). Never a price. */
  boxes?: Partial<Record<BoxKind, number>>;
}

/** Who moved it: a department, and what for if it has several reasons (`archive.level`, `box.ad`). */
export type Source = DeptId | `${DeptId}.${string}`;

interface Moved {
  cash: number;
  data: number;
  cards: number;
  gear: number;
  boxes: number;
}
const moved = new Map<Source, Moved>();

/** Send what has moved since the last time. Runs by itself at the end of the current go of the script. */
function report(): void {
  const all = [...moved];
  moved.clear();
  for (const [src, m] of all) {
    const out = Object.fromEntries(Object.entries(m).filter(([, n]) => n !== 0));
    if (Object.keys(out).length) event('wallet', { src, ...out });
  }
}

function note(src: Source, d: Partial<Moved>): void {
  if (!moved.size) queueMicrotask(report);
  const m = moved.get(src) ?? { cash: 0, data: 0, cards: 0, gear: 0, boxes: 0 };
  m.cash += d.cash ?? 0;
  m.data += d.data ?? 0;
  m.cards += d.cards ?? 0;
  m.gear += d.gear ?? 0;
  m.boxes += d.boxes ?? 0;
  moved.set(src, m);
}

/** An amount as it is paid: whole, never below 0 (a NaN from a broken field is 0, not a broken purse). */
const whole = (n: number | undefined): number => (n !== undefined && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

/** Whether a price can be asked at all: one that came out NaN, endless or below 0 buys nothing, rather than being
 *  free (§3.3.215). */
const sound = (n: number | undefined): boolean => n === undefined || (Number.isFinite(n) && n >= 0);

const cardList = (p: Purse): [CardId, number][] =>
  (Object.entries(p.cards ?? {}) as [CardId, number][]).map(([id, n]): [CardId, number] => [id, whole(n)]);

/** Pay `p` to the player. Fractions are dropped. */
export function give(save: Save, p: Purse, src: Source): void {
  const c = coreForWallet(save);
  const [cash, data] = [whole(p.cash), whole(p.data)];
  save.cash = Math.min(MOST_CASH, save.cash + cash);
  c.data += data;
  let cards = 0;
  for (const [id, n] of cardList(p)) {
    if (!n) continue;
    c.cards[id] = (c.cards[id] ?? 0) + n;
    cards += n;
  }
  // however many: the gear store takes them all in, and merges what it has no room for (§3.3.206)
  const gear = (p.gear ?? []).filter((g) => Number.isSafeInteger(g) && g >= 0);
  c.gear.push(...gear);
  let boxes = 0;
  for (const k of BOX_KINDS) {
    const n = whole(p.boxes?.[k]);
    if (n) c.boxes[k] = (c.boxes[k] ?? 0) + n;
    boxes += n;
  }
  note(src, { cash, data, cards, gear: gear.length, boxes });
}

/** Whether the player has all of `p`. Prices are cash, data and cards; boxes are none, and gear is not something a price asks
 *  for by number (merging it is the backpack's own business, G11). */
export function can(save: Save, p: Purse): boolean {
  const c = coreForWallet(save);
  return (
    [p.cash, p.data, ...Object.values(p.cards ?? {})].every(sound) &&
    save.cash >= whole(p.cash) &&
    c.data >= whole(p.data) &&
    cardList(p).every(([id, n]) => (c.cards[id] ?? 0) >= n) &&
    !p.gear?.length &&
    !BOX_KINDS.some((k) => whole(p.boxes?.[k]))
  );
}

/** Take all of `p`, or nothing and false. */
export function spend(save: Save, p: Purse, src: Source): boolean {
  if (!can(save, p)) return false;
  const c = coreForWallet(save);
  const [cash, data] = [whole(p.cash), whole(p.data)];
  save.cash -= cash;
  c.data -= data;
  let cards = 0;
  for (const [id, n] of cardList(p)) {
    const left = (c.cards[id] ?? 0) - n;
    if (left > 0) c.cards[id] = left;
    else delete c.cards[id];
    cards += n;
  }
  note(src, { cash: -cash, data: -data, cards: -cards });
  return true;
}

/** Hand the waiting gear over to the backpack, oldest first (G11): all of it, or up to `most` pieces. */
export const takeGear = (save: Save, most = Infinity): number[] =>
  coreForWallet(save).gear.splice(0, Math.max(0, most));

/** Hand every waiting box over to the test bay (G05). */
export function takeBoxes(save: Save): Partial<Record<BoxKind, number>> {
  const c = coreForWallet(save);
  const all = c.boxes;
  c.boxes = {};
  return all;
}
