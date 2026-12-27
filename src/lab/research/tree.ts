// G07: research as numbers (docs/养成系统方案.md §5.4) -- the crash data a race is worth, and the four lines of
// fifteen layers of five levels it buys, with what each level costs, does and waits for. Pure, and it knows no
// save: the growth simulator (scripts/grow/research.ts) runs on the same functions.

import type { Add } from '../core/dept';
import { climb } from '../core/climb';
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

/** Cash of the first level of layer 1, before the class's price. */
const CASH = 180;

/** Level `r` (1 to 5) of layer `t`. */
export const costOf = (t: number, r: number): { cash: number; data: number } => ({
  cash: priceAt(CASH * t * r, LAYER_CLASS[t - 1]),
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

/**
 * G22, basic research: beside a line's last layers, one node without an end. A level of layer t is worth half a percent
 * times t, and so the node goes on from there: its first five levels are a sixteenth layer (whose fifth would cost
 * 15 x 16 x 5 = 1200 data by the tree's own rule), the next five a seventeenth. Only the cash grows, and hardly:
 * at 6 % a level (§5.4's first number) the node stood still by the 180th hour. It starts at what the tree's last
 * level costs, and the player is a tenth stronger every fifty hours to the 300th (§3.3.201, §3.3.212).
 */
export const BASIC = { cash: CASH * LAYERS * LEVELS, data: 1200, grows: 1.002, step: 5, purse: 5 };
/** Past any level a player gets to (a hundred by hour 300, 140 by hour 600): a save that says more is broken. */
export const MOST_BASIC = 1000;
/** Levels bought in each line's last node. */
export type Basics = Readonly<Record<Line, number>>;

/** Level `n` (from 1) of a line's last node, in cash and data. */
export const basicCost = (n: number): { cash: number; data: number } => ({
  cash: Math.round(climb(priceAt(BASIC.cash, LAYER_CLASS[LAYERS - 1]), BASIC.grows, n - 1, MOST_BASIC - 1)),
  data: BASIC.data,
});

/** Permille of attack or defence in `n` levels. */
function past(n: number): number {
  const whole = Math.floor(n / LEVELS);
  const layers = LEVELS * ((LAYERS + 1) * whole + (whole * (whole - 1)) / 2);
  return BASIC.step * (layers + (n % LEVELS) * (LAYERS + 1 + whole));
}

/** What `n` levels of a line's last node add. Attack, defence and what a race pays are all that may grow without
 *  an end (§4.2): the drive line's own numbers stand at the licence's caps, so its node is the push behind the
 *  blow and the frame that takes one, half of each. The business one is plain points, or it would pay for itself. */
export function basicAdd(line: Line, n: number): Add {
  if (n <= 0) return {};
  const power = past(Math.min(MOST_BASIC, n));
  if (line === 'structure') return { defence: power, wingDefence: power };
  if (line === 'strike') return { attack: power };
  if (line === 'business') return { cash: BASIC.purse * n, data: BASIC.purse * n };
  return { attack: Math.floor(power / 2), defence: Math.ceil(power / 2) };
}

/** Layers of a line that are bought in full before its last node opens. It was all fifteen, and who buys the cheapest
 *  thing first never filled the last two: nothing was left to grow by from the 170th hour on (§3.3.259). */
export const BASIC_AT = 13;
/** Whether a line's last node is open. */
export const deepEnough = (l: Levels): boolean =>
  Array.from({ length: BASIC_AT }, (_, i) => levelsIn(l, i + 1)).every((n) => n >= LEVELS);

/** What the tree adds with its last nodes. */
export const allAdd = (tree: Tree, basic: Basics): Add =>
  LINES.reduce<Add>((sum, k) => plus(sum, deepEnough(tree[k]) ? basicAdd(k, basic[k]) : {}), treeAdd(tree));

/** `l` with one level more in layer `t`. */
export const withLevel = (l: Levels, t: number): number[] =>
  Array.from({ length: Math.max(l.length, t) }, (_, i) => (l[i] ?? 0) + (i === t - 1 ? 1 : 0));

/** What the next level of layer `t` adds by itself. */
export const stepAdd = (line: Line, l: Levels, t: number): Add =>
  over(lineAdd(line, l), lineAdd(line, withLevel(l, t)));

/** What level `n` of a line's last node adds by itself. */
export const basicStep = (line: Line, n: number): Add => over(basicAdd(line, n - 1), basicAdd(line, n));

/** What `after` has over `before`. */
function over(before: Add, after: Add): Add {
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
