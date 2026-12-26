// P07 (§3.3.235): which cash packs have been paid, by the platform's own order, so that one purchase is paid once
// however often it is heard of: a reopened game, a retry, two tabs, a purchase list that read empty for a moment
// (the Bridge gives an empty one when its read fails). In the store's lazy chunk with src/platformPay.ts.
//
// Two places. `mon.paid` in the save is what this save has been paid. The receipt, a key of its own in the
// platform's storage, is written before the pack is spent there: once spent the platform no longer lists it, and
// if the save with the cash in it was lost (never written, or written over by an older tab) the receipt is all
// that is left to pay it by. No receipt written, no spending.
//
// `mon.packDue` (T13) stays what it was, one paid and not yet spent, for the builds and the platforms without
// order numbers; `mon.packFor` says which order it stands for. P08 (§3.3.250): those two are the small pack's; the
// other packs' marks are in `mon.due`, by product, each with its order. The platform sells and spends by product, so
// one pack waiting to be spent says nothing about the others.
//
// §3.3.241: bought cash goes with the save. Clearing the device or deleting the save keeps the orders in the book at
// 0 (`strikeBook`), so the empty save knows they were paid; the receipt's amounts are struck to match (`strike`),
// or a save from before the purchase that came back would be paid them. What is not in the book never arrived, and
// is left alone on both.

import { payHost } from './platform';
import { within } from './within';
import { isPack, type Pack } from './paidGoods';
import type { Save } from './meta';

/** The pack that was sold alone until P08: a slip that names none is one of these. */
const FIRST: Pack = 'cash_pack_small';

/** One paid pack: what the platform calls the purchase, and the cash it gave. In the receipt also when. */
interface Slip {
  k: string[];
  c: number;
  /** Which pack, when it is not the small one. */
  p?: string;
  t?: number;
}

const BOOK = 40;
export const RECEIPT = 'paid';
const RECEIPTS = 10;
const RECEIPT_S = 30 * 86_400;
const STORE_MS = 8000;

/** What the platform calls a purchase: its order number and its external id, each when it gives one. */
export function keysOf(got: unknown): string[] {
  const g = (got && typeof got === 'object' ? got : {}) as Record<string, unknown>;
  const out: string[] = [];
  for (const [kind, v] of [
    ['o', g.orderId],
    ['e', g.externalId],
  ] as const)
    if ((typeof v === 'string' && v && v.length <= 200) || typeof v === 'number') out.push(`${kind}:${v}`);
  return out;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
const slips = (v: unknown): Slip[] =>
  Array.isArray(v)
    ? (v as (Slip | null)[]).flatMap((x) => {
        const k = strings(x?.k);
        return x && k.length ? [{ ...x, k, c: Number.isFinite(x.c) && x.c > 0 ? Math.floor(x.c) : 0 }] : [];
      })
    : [];
const meets = (a: string[], b: string[]): boolean => a.some((k) => b.includes(k));
/** Neither names itself in a way the other does, so they cannot be told apart. */
const apart = (a: string[], b: string[]): boolean => !a.some((k) => b.some((j) => j[0] === k[0]));

function book(save: Save, slip: Slip): void {
  save.mon.paid = [...slips(save.mon.paid), slip].slice(-BOOK);
}

const isPaid = (save: Save, keys: string[]): boolean => slips(save.mon.paid).some((s) => meets(s.k, keys));

const dueOf = (save: Save): Record<string, unknown> => {
  const d = save.mon.due;
  return d && typeof d === 'object' && !Array.isArray(d) ? { ...(d as Record<string, unknown>) } : {};
};

/** The order of the pack `id` that is paid and not yet spent ([] when it has no number); null when there is none. */
function waitingFor(save: Save, id: Pack): string[] | null {
  if (id === FIRST) return save.mon.packDue === true ? strings(save.mon.packFor) : null;
  const d = dueOf(save)[id];
  return Array.isArray(d) ? strings(d) : null;
}

/** Whether a pack `id` is paid and not yet spent. */
export const isDue = (save: Save, id: Pack): boolean => waitingFor(save, id) !== null;

function setDue(save: Save, id: Pack, keys: string[]): void {
  if (id !== FIRST) save.mon.due = { ...dueOf(save), [id]: keys };
  else {
    save.mon.packDue = true;
    if (keys.length) save.mon.packFor = keys;
    else delete save.mon.packFor;
  }
}

/**
 * Whether the save has been paid the pack `id` the platform calls `keys`: by the book, or because one is paid and not
 * spent and the two cannot be told apart. The second is a save from before the book, or a platform that gives no
 * order numbers: its listing is taken for the paid one, as it always was.
 */
export function isKnown(save: Save, id: Pack, keys: string[]): boolean {
  const due = waitingFor(save, id);
  return isPaid(save, keys) || (!!due && apart(due, keys));
}

/** The cash packs in this save's book are gone with its cash: their orders stay in it, at 0. */
export function strikeBook(mon: Save['mon']): void {
  const had = slips(mon.paid);
  if (had.length) mon.paid = had.map((s) => ({ k: s.k, c: 0 }));
}

/** Pay a pack `id` worth `cash` the platform calls `keys`, unless this save has been paid it. Whether it paid. */
export function payOnce(save: Save, id: Pack, keys: string[], cash: number): boolean {
  const p = id === FIRST ? {} : { p: id };
  if (isKnown(save, id, keys)) {
    if (keys.length && !isPaid(save, keys)) {
      const due = [...(waitingFor(save, id) ?? []), ...keys]; // now it has a name
      book(save, { k: due, c: 0, ...p });
      setDue(save, id, due);
    }
    return false;
  }
  save.cash += cash;
  setDue(save, id, keys);
  if (keys.length) book(save, { k: keys, c: cash, ...p });
  return true;
}

/** The paid pack `id` is spent on the platform: none of it is due any more. Whether there was a mark. */
export function settled(save: Save, id: Pack): boolean {
  if (!isDue(save, id)) return false;
  if (id === FIRST) {
    delete save.mon.packDue;
    delete save.mon.packFor;
    return true;
  }
  const { [id]: _, ...rest } = dueOf(save);
  if (Object.keys(rest).length) save.mon.due = rest;
  else delete save.mon.due;
  return true;
}

/** The receipt as it is stored now; null when it could not be read, [] when there is none. */
async function readReceipt(): Promise<Slip[] | null> {
  const st = payHost().bridge?.storage;
  if (!st) return null;
  try {
    const [v] = await within(st.get([RECEIPT]), STORE_MS, 'receipt read');
    return slips(typeof v === 'string' ? JSON.parse(v) : v);
  } catch {
    return null;
  }
}

/** Store the receipt. Whether it was written. */
async function writeReceipt(next: Slip[]): Promise<boolean> {
  const st = payHost().bridge?.storage;
  if (!st) return false;
  try {
    await within(st.set([RECEIPT], [JSON.stringify(next)]), STORE_MS, 'receipt write');
    return true;
  } catch {
    return false;
  }
}

/**
 * Strike from the receipt what this save's book has at 0 (`strikeBook`). `had`: the receipt as just read. A write
 * that fails is made up for by the next launch (`fromReceipt`); until then the book alone keeps them from being paid.
 */
export async function strike(save: Save, had?: Slip[] | null): Promise<void> {
  const now = had ?? (await readReceipt()) ?? [];
  const gone = slips(save.mon.paid).filter((s) => !s.c);
  const next = now.map((s) => (s.c && gone.some((g) => meets(g.k, s.k)) ? { ...s, c: 0 } : s));
  if (next.some((s, i) => s !== now[i])) await writeReceipt(next);
}

/**
 * Put the paid packs `keys` name on the receipt. True: it is safe to spend them, because they are on it now, or
 * because there is nothing to write (no order number) or nowhere to (a host without storage).
 */
export async function sign(save: Save, keys: string[][]): Promise<boolean> {
  const st = payHost().bridge?.storage;
  const mine = slips(save.mon.paid).filter((s) => keys.some((k) => meets(s.k, k)));
  if (!st || !mine.length) return true;
  const had = await readReceipt();
  if (!had) return false;
  const add = mine.filter((s) => !had.some((h) => meets(h.k, s.k)));
  if (!add.length) return true;
  const t = Math.round(Date.now() / 1000);
  return writeReceipt([...had, ...add.map((s) => ({ ...s, t }))].slice(-RECEIPTS));
}

/** Pay what the receipt has and this save does not know of. Which packs that was. */
export async function fromReceipt(save: Save): Promise<Pack[]> {
  const old = Date.now() / 1000 - RECEIPT_S;
  const had = (await readReceipt()) ?? [];
  const paid: Pack[] = [];
  for (const s of had) {
    if (!((s.t ?? 0) > old) || isPaid(save, s.k)) continue;
    save.cash += s.c;
    book(save, { k: s.k, c: s.c, ...(isPack(s.p) ? { p: s.p } : {}) });
    if (s.c) paid.push(isPack(s.p) ? s.p : FIRST);
  }
  await strike(save, had);
  return paid;
}

/** One paying matter at a time: a purchase, a restore, a late check and clearing the device never cross each other. */
let line: Promise<unknown> = Promise.resolve();
export function inLine<T>(fn: () => Promise<T>): Promise<T> {
  const next = line.then(fn);
  line = next.catch(() => {});
  return next;
}
