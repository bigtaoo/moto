// The growth simulator's shared state (G00, docs/养成开发计划.md §3): one player, a wallet, a place on the
// ladder, and a list of departments that each keep their own books. No race is run here: ./outcome.ts draws
// them from the probe table. Same seed, same player, same departments: the same life, to the digit.

import type { Today } from './pay';
import { DOUBLE_CAP, LAB_AD_CAP } from '../../src/adCap';
import { rebornPay } from '../../src/career';
import { CLASS_PRICE } from '../../src/lab/core/price';
import type { Outcomes } from './outcome';

/** Races an hour, menus and all (docs/养成系统方案.md §3.1). Every clock here counts races, not seconds. */
export const PER_HOUR = 18;
export const CLASS_NAMES = ['D', 'C', 'B', 'A', 'S', 'SS', '传奇'];
/** Prize and price multipliers of the seven licence classes (§6.1), the game's own. */
export const PRIZE = CLASS_NAMES.map((_, k) => rebornPay(k));
export const PRICE = CLASS_PRICE;

export type Kind = 'main' | 'rally' | 'tower' | 'league' | 'hunt' | 'free';

/** The ads a player who takes every one of them watches in a day (src/adCap.ts); the dummy's launch is not modelled. */
export type Ad = 'double_cash' | 'box_all' | 'idle_double' | 'market_draw';

export interface Player {
  name: string;
  /** Races a day, in full races. */
  perDay: number;
  races: number;
  /** Rides nothing but the career's cups. */
  cups?: boolean;
  /** Takes every ad that pays, up to the day's cap. */
  ads?: boolean;
  /** Buys the dearest thing they can pay for, not the cheapest. */
  dear?: boolean;
}

/** Whether there is one more of `slot` to watch today, for a player who does. */
export const watching = (s: State, slot: Ad): boolean =>
  !!s.who.ads && (s.today.ads[slot] ?? 0) < (slot === 'double_cash' ? DOUBLE_CAP[slot] : LAB_AD_CAP[slot]);

/** The same, and if there is, it is watched. */
export function watchAd(s: State, slot: Ad): boolean {
  if (!watching(s, slot)) return false;
  s.today.ads[slot] = (s.today.ads[slot] ?? 0) + 1;
  return true;
}

/** One finished run of any mode, as its departments see it. */
export interface Race {
  kind: Kind;
  /** Its length in full races: a rally stage 0.6, a tower floor 0.4. */
  weight: number;
  /** What it counts for of a cup race in xp, data and boxes, as the game hands it over (`Finish.share`). */
  share: number;
  cls: number;
  tier: number;
  div: number;
  ratio: number;
  place: number;
  kos: number;
  falls: number;
  /** Of those, the ones a rival's blow did: what dents the ride. */
  downs: number;
  near: number;
  shoves: number;
  /** The one race of an exam or a skipped cup. */
  one: 'exam' | 'skip' | '';
  /** Which race of its cup, from 0; -1 for one that is in none. */
  leg: number;
  /** A race of the career's cups, an old cup ridden again too. */
  cup: boolean;
  /** The longest chain of knockdowns, and grudges settled. */
  chain: number;
  grudge: number;
  /** Cash it paid, everything counted. */
  pay: number;
}

export type Box = 'paper' | 'iron' | 'safe';

/** What a department hands the player. Each part goes to the department that keeps it, or nowhere if that is left out. */
export interface Gift {
  cash?: number;
  data?: number;
  cards?: number;
  /** The cards are for the ride in use. */
  mine?: boolean;
  gear?: number;
  /** The first of them is of this quality at least, for the slot that needs it most (a champion's, src/lab/box/rules.ts). */
  sure?: number;
  /** The gear's class; the player's own if left out. */
  cls?: number;
  box?: Box;
}

/** Attack and defence on top of 1 (0.27 is +27%), top speed in m/s before the class's cap. */
export interface Power {
  atk: number;
  def: number;
  top: number;
}

/** Shares on top: 0.3 is +30%. `cards` is extra cards in every box, `idleH` extra hours of idle cap. */
export interface Bonus {
  cash: number;
  data: number;
  idle: number;
  cards: number;
  idleH: number;
}

/** Something for sale right now. */
export interface Buy {
  sink: string;
  cash: number;
  data?: number;
  /** Adds attack, defence, speed or a better ride; the rest is bought with money left over. */
  power: boolean;
  /** A ride or a crew member: something to save up for. */
  goal?: boolean;
  /** 0 first; money left over after everything of a lower number buys the next. */
  rank: number;
  take: () => void;
}

export interface Line {
  name: string;
  done: number;
  of: number;
}

/** One run a side mode offers now. */
export interface Offer {
  weight: number;
  share: number;
  cls: number;
  tier: number;
  div: number;
  /** The rivals' multiplier. */
  foe: number;
}

/** A mode besides the main line, kept by its department. */
export interface Mode {
  kind: Kind;
  /** Hours of the hundred it is meant to take (§6.7): the weight a player picks it with. */
  share: number;
  /** Full races one pick lasts: a rally run is picked once and rides its eight stages. */
  length: number;
  /** The next run, or nothing: no week's race left, or a wall. */
  offer(s: State): Offer | undefined;
  /** What the run on offer pays: the game's own function. */
  pay(s: State, o: Offer, place: number, ratio: number): number;
  done(s: State, r: Race): void;
}

export interface Dept {
  /** Folder name under src/lab. */
  dir: string;
  start(s: State): void;
  open(s: State): boolean;
  day?(s: State): void;
  race?(s: State, r: Race): void;
  take?(s: State, g: Gift): void;
  mode?: Mode;
  power?(s: State): Partial<Power>;
  bonus?(s: State): Partial<Bonus>;
  buys?(s: State): Buy[];
  /** Cash that everything opened by class `cls` costs, all told. Sinks without an end count what was spent. */
  room?(s: State, cls: number): Record<string, number>;
  /** Cash still to be spent on what is open now. */
  left?(s: State): number;
  /** Growth lines with an end (the seven of §3.4 check 1 and a few more). */
  lines?(s: State): Line[];
}

export interface State {
  who: Player;
  rng: () => number;
  outcomes: Outcomes;
  depts: readonly Dept[];
  has: ReadonlySet<string>;
  /** Each department's own books, by folder name. What the save would hold. */
  at: Record<string, unknown>;
  /** Runs finished, and the same in full races. */
  runs: number;
  /** Cup races finished: what every door opens by (src/opens.ts). */
  cups: number;
  races: number;
  day: number;
  today: Today;
  cash: number;
  /** Of that cash, what is put by for a big thing. */
  jar: number;
  data: number;
  cls: number;
  tier: number;
  div: number;
  plus: number;
  book: Book;
}

/** What one run left behind. */
export interface Entry {
  at: number;
  kind: Kind;
  pay: number;
  gifts: number;
  /** Something that adds power was bought, or could have been. */
  power: boolean;
  /** Cash still to spend on what is open, and the cheapest thing for sale. */
  left: number;
  cheapest: number;
}

/** The player at one moment. */
export interface Shot {
  at: number;
  cls: number;
  tier: number;
  plus: number;
  ratio: number;
  power: Power;
  lines: Line[];
  got: Record<string, number>;
}

/** The player on the last cell of a class, on the way out: §3.5 of the design is this, class by class. */
export interface End {
  at: number;
  foe: number;
  ratio: number;
  power: Power;
  /** Mean of attack and defence by department. */
  parts: Record<string, number>;
}

/** What the checks read afterwards. */
export interface Book {
  /** First time each new thing turned up, in full races. */
  news: { at: number; what: string }[];
  seen: Set<string>;
  /** Cash by class: earned, and spent by sink. */
  earned: number[];
  spent: Record<string, number>[];
  /** When each class was reached, and how strong the player left it. */
  reached: number[];
  ends: End[];
  /** Rewards other than race cash. */
  gifts: number;
  got: Record<string, number>;
  /** One entry a run, for the checks that ask about every stretch of play. */
  log: Entry[];
  shots: Shot[];
}

export function news(s: State, what: string): void {
  if (s.book.seen.has(what)) return;
  s.book.seen.add(what);
  s.book.news.push({ at: s.races, what });
}

export function earn(s: State, from: string, cash: number): void {
  const n = Math.round(cash);
  s.cash += n;
  s.book.earned[s.cls] += n;
  s.book.got[from] = (s.book.got[from] ?? 0) + n;
}

export function spend(s: State, sink: string, cash: number): void {
  const n = Math.min(s.cash, Math.round(cash));
  s.cash -= n;
  const b = s.book.spent[s.cls];
  b[sink] = (b[sink] ?? 0) + n;
}

/** Hand a gift out: cash and data to the wallet, the rest to the departments. */
export function give(s: State, from: string, g: Gift): void {
  s.book.gifts++;
  if (g.cash) earn(s, from, g.cash);
  if (g.data) addData(s, g.data);
  for (const k of ['cards', 'gear'] as const) if (g[k]) s.book.got[k] = (s.book.got[k] ?? 0) + (g[k] as number);
  if (g.cards || g.gear || g.box) for (const d of s.depts) d.take?.(s, g);
}

export function addData(s: State, n: number): void {
  s.data += n;
  s.book.got.data = (s.book.got.data ?? 0) + n;
}

export function power(s: State): Power {
  const p: Power = { atk: 0, def: 0, top: 0 };
  for (const d of s.depts) {
    const q = d.power?.(s);
    if (!q) continue;
    p.atk += q.atk ?? 0;
    p.def += q.def ?? 0;
    p.top += q.top ?? 0;
  }
  return p;
}

/** Note how the player leaves class `cls`, whose last cell's rivals are `foe`. */
export function leave(s: State, foe: number): void {
  const p = power(s);
  const parts: Record<string, number> = {};
  for (const d of s.depts) {
    const q = d.power?.(s);
    const mean = ((q?.atk ?? 0) + (q?.def ?? 0)) / 2;
    if (mean) parts[d.dir] = mean;
  }
  s.book.ends[s.cls] = { at: s.races, foe, ratio: strength(p) / foe, power: p, parts };
}

export function bonus(s: State): Bonus {
  const b: Bonus = { cash: 0, data: 0, idle: 0, cards: 0, idleH: 0 };
  for (const d of s.depts) {
    const q = d.bonus?.(s);
    if (q) for (const k of Object.keys(q) as (keyof Bonus)[]) b[k] += q[k] ?? 0;
  }
  return b;
}

/** Attack and defence weigh the same (G00 measured both, §4.3 of the design): the root of their product. */
export const strength = (p: Power): number => Math.sqrt((1 + p.atk) * (1 + p.def));

/** A department's own books. */
export const own = <T>(s: State, dir: string): T => s.at[dir] as T;

/** Whole number near `x`: the fraction is a chance of one more. */
export const whole = (s: State, x: number): number => Math.floor(x + s.rng());
