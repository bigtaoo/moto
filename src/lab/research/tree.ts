// G07: research as numbers (docs/养成系统方案.md §5.4) -- the crash data a race is worth, and the four lines of
// fifteen layers of five levels it buys, with what each level costs, does and waits for. Pure, and it knows no
// save: the growth simulator (scripts/grow/research.ts) runs on the same functions.

import type { Add } from '../core/dept';
import { priceAt } from '../core/price';

/** What a race did, as far as crash data goes. */
export interface Deeds {
  falls: number;
  kos: number;
  /** Riders sent into the traffic or a barrier; the race does not count those as knock-offs. */
  shoves: number;
  near: number;
}
/** The most of each that count in one race: from there on, falling some more is only falling. */
export const MOST: Deeds = { falls: 8, kos: 10, shoves: 10, near: 10 };
export const PAYS: Deeds = { falls: 3, kos: 4, shoves: 3, near: 1 };
export const FINISH_PAY = 10;

/** `d` with only what counts. */
export const counted = (d: Deeds): Deeds => ({
  falls: Math.min(MOST.falls, d.falls),
  kos: Math.min(MOST.kos, d.kos),
  shoves: Math.min(MOST.shoves, d.shoves),
  near: Math.min(MOST.near, d.near),
});

/** The crash data of a race that counts for `share`, with the departments' `more` permille on top. */
export function dataFor(d: Deeds, share: number, more: number): number {
  const c = counted(d);
  const n = FINISH_PAY + PAYS.falls * c.falls + PAYS.kos * c.kos + PAYS.shoves * c.shoves + PAYS.near * c.near;
  return Math.floor((n * share * (1000 + more)) / 1000);
}

/** What a race from before the lab is paid, an ordinary one's 45 less a little. It was half (22), and an old career
 *  with cash to spare then ran out of data at half the power its season asks for (R10). */
export const PAST_PAY = 40;

export const LINES = ['structure', 'drive', 'strike', 'business'] as const;
export type Line = (typeof LINES)[number];
export const LAYERS = 15;
export const LEVELS = 5;
/** Levels of a layer that open the next one. */
export const OPENS_AT = 3;
/** The licence class each layer waits for: three in D, then two a class. */
export const LAYER_CLASS: readonly number[] = [0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6];

/** Levels bought in a line, layer by layer: `[5, 3]` is the first layer and three of the second. */
export type Levels = readonly number[];
export type Tree = Readonly<Record<Line, Levels>>;

export const levelsIn = (l: Levels, layer: number): number => l[layer - 1] ?? 0;

/** Level `r` (1 to 5) of layer `t`. */
export const costOf = (t: number, r: number): { cash: number; data: number } => ({
  cash: priceAt(220 * t * r, LAYER_CLASS[t - 1]),
  data: 15 * t * r,
});

/** Layers whose completion adds an hour to the idle cap, and the one that adds a card to every box. */
const HOUR_AT: readonly number[] = [3, 6, 9, 12];
const CARD_AT = LAYERS;

/** What `n` levels of layer `t` add. The licence's cap holds top speed, not the other two of the drive line,
 *  so a level bought at the cap is felt all the same. */
const LAYER: Record<Line, (t: number, n: number) => Add> = {
  structure: (t, n) => ({ defence: 5 * t * n, wingDefence: 5 * t * n }),
  drive: (_, n) => ({ top: 40 * n, accel: 2 * n, steer: n }),
  strike: (t, n) => ({ attack: 5 * t * n, bowl: 4 * n }),
  business: (t, n) => ({
    cash: 4 * n,
    data: 4 * n,
    idle: n >= LEVELS && HOUR_AT.includes(t) ? 1 : 0,
    boxCards: n >= LEVELS && t === CARD_AT ? 1 : 0,
  }),
};

type Num = Exclude<keyof Add, 'knack' | 'perk2'>;
const plus = (a: Add, b: Add): Add => {
  const out: Add = { ...a };
  for (const [k, v] of Object.entries(b) as [Num, number][]) out[k] = (out[k] ?? 0) + v;
  return out;
};

/** What a line adds. */
export const lineAdd = (line: Line, l: Levels): Add =>
  l.reduce<Add>((sum, n, i) => plus(sum, LAYER[line](i + 1, n)), LAYER[line](1, 0));

/** What the whole tree adds. */
export const treeAdd = (tree: Tree): Add => LINES.reduce<Add>((sum, k) => plus(sum, lineAdd(k, tree[k])), {});

/** `l` with one level more in layer `t`. */
export const withLevel = (l: Levels, t: number): number[] =>
  Array.from({ length: Math.max(l.length, t) }, (_, i) => (l[i] ?? 0) + (i === t - 1 ? 1 : 0));

/** What the next level of layer `t` adds by itself. */
export function stepAdd(line: Line, l: Levels, t: number): Add {
  const before = lineAdd(line, l);
  const after = lineAdd(line, withLevel(l, t)) as Record<Num, number>;
  const out: Add = {};
  for (const [k, v] of Object.entries(after) as [Num, number][]) {
    const d = v - (before[k] ?? 0);
    if (d) out[k] = d;
  }
  return out;
}

/** What layer `t` of a line still waits for; null when it is open. `need` more levels in the layer under it, or
 *  licence class `cls`: that first, since no buying gets past it. */
export function shut(l: Levels, t: number, cls: number): { need: number } | { cls: number } | null {
  if (LAYER_CLASS[t - 1] > cls) return { cls: LAYER_CLASS[t - 1] };
  const need = t > 1 ? OPENS_AT - levelsIn(l, t - 1) : 0;
  return need > 0 ? { need } : null;
}

/** The layers of a line that are open and not finished, lowest first. */
export const openLayers = (l: Levels, cls: number): number[] =>
  Array.from({ length: LAYERS }, (_, i) => i + 1).filter((t) => levelsIn(l, t) < LEVELS && !shut(l, t, cls));

/** The first layer of a line that is still locked, or null when all of them are open. */
export const nextShut = (l: Levels, cls: number): number | null =>
  Array.from({ length: LAYERS }, (_, i) => i + 1).find((t) => shut(l, t, cls)) ?? null;
