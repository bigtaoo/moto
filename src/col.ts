// S14: what the save's `col` holds -- the week's tasks, what the player has met on the road for the book,
// the lifetime counts the new achievements need and which of the book's rewards were taken. The first
// screen stores it as it found it (src/meta.ts); this checks every field where it is read, in the lazy
// chunks that use it.

import { readWeekly, weekOf, type Weekly } from './weekly';
import { gameNow } from './clock';

/** Things met on the road: rivals' names (and 'boss', 'thug'), weapon kinds, hazards, themes ridden. */
export type SeenKind = 'r' | 'w' | 'h' | 't';
export interface Counts {
  near: number;
  shoves: number;
  falls: number;
  /** Weekly tasks finished, all weeks. */
  tasks: number;
}
export interface Col {
  wk: Weekly;
  seen: Record<SeenKind, string[]>;
  n: Counts;
  /** S14's achievements won (src/ach2.ts ids). */
  ach: string[];
  /** The book's pages whose reward was taken (src/book.ts). */
  book: string[];
}

const strs = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length < 24))] : [];
const count = (v: unknown): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * The save's collection, checked, for `now` (ms): written back onto the save, so what a lazy chunk changes
 * is what the next storeSave writes.
 */
export function colOf(save: { col: Record<string, unknown> }, now = gameNow()): Col {
  const o = save.col;
  const seen = (o.seen ?? {}) as Record<string, unknown>;
  const n = (o.n ?? {}) as Record<string, unknown>;
  const c: Col = {
    wk: readWeekly(o.wk, weekOf(now)),
    seen: { r: strs(seen.r), w: strs(seen.w), h: strs(seen.h), t: strs(seen.t) },
    n: { near: count(n.near), shoves: count(n.shoves), falls: count(n.falls), tasks: count(n.tasks) },
    ach: strs(o.ach),
    book: strs(o.book),
  };
  save.col = c as unknown as Record<string, unknown>;
  return c;
}

/** Mark things met; true if any was new. */
export function see(c: Col, k: SeenKind, ids: Iterable<string>): boolean {
  let fresh = false;
  for (const id of ids) {
    if (c.seen[k].includes(id)) continue;
    c.seen[k].push(id);
    fresh = true;
  }
  return fresh;
}
