// G12: the rally's part of the save, and the run under way. Every field is checked each time it is read. A run
// that came in broken is dropped by itself; the levels cleared and the week's best stand.

import type { Save } from '../../meta';
import { count, isRec, part } from '../core/state';
import type { LabSave } from '../core/dept';
import { MODS } from './mods';
import { BACK, KEEP, LEVELS, SLIPS, STAKE_TOP, STAGES } from './table';

export interface Run {
  lv: number;
  /** The week it set off in (src/weekly.ts): its route stays that week's to the end. */
  w: number;
  /** X04: it set off with the clock held (src/clock.ts), so `w` was gone by already: it counts for the week it ends
   *  in (./rules.ts `record`). */
  held?: boolean;
  /** Decides what it is offered. Below 1e9. */
  seed: number;
  /** Stages behind it. */
  at: number;
  slips: number;
  /** The damage of this run alone, 0 to 1; the career's is neither in it nor touched by it. */
  wear: number;
  /** Mods picked, one after each stage; one fewer than `at` while an offer waits. */
  picks: number[];
  /** The three on offer, kept as they were first seen. Empty: none. */
  offer: number[];
  /** A stage has started and not come back. */
  on: boolean;
  /** Stages left half way. */
  left: number;
  /** The ad's slip has been taken. */
  ad: boolean;
  /** Staked on clearing the level. */
  stake: number;
  /** How many times over the stake is paid: the least any stage was set off at (`backFor`); none yet, `BACK`. */
  back?: number;
  /** Prize money so far, for the last card. */
  cash: number;
  pts: number;
}

export interface Best {
  pts: number;
  lv: number;
  /** Stages finished. */
  n: number;
}

export interface Rally {
  /** The highest level cleared. */
  clear: number;
  run: Run | null;
  best: { w: number; top: Best[] };
}

/** More picks than stages: the ad and the slips add none. */
const mods = (v: unknown): number[] | null =>
  Array.isArray(v) && v.every((i) => Number.isInteger(i) && i >= 0 && i < MODS.length) ? (v as number[]) : null;

function runOf(v: unknown, clear: number): Run | null {
  if (!isRec(v)) return null;
  const n = (x: unknown, min: number, max: number): number | null => {
    const c = count(x);
    return c !== null && c >= min && c <= max ? c : null;
  };
  const lv = n(v.lv, 1, Math.min(LEVELS, clear + 1));
  const [w, seed] = [count(v.w), count(v.seed)];
  const at = n(v.at, 0, STAGES);
  const slips = n(v.slips, 0, SLIPS + 2);
  const picks = mods(v.picks);
  if (lv === null || w === null || seed === null || at === null || slips === null || !picks) return null;
  // stages and picks go hand in hand; an offer is made again if it is not whole
  if (picks.length !== at && picks.length !== at - 1) return null;
  const offer = mods(v.offer) ?? [];
  // into the same object: whoever holds the run still holds it after another read
  return Object.assign(v, {
    lv,
    w,
    held: v.held === true || undefined,
    seed,
    at,
    slips,
    wear: typeof v.wear === 'number' && v.wear >= 0 && v.wear <= 1 ? v.wear : 0,
    picks,
    offer: offer.length === 3 && picks.length < at ? offer : [],
    on: v.on === true && at < STAGES,
    left: count(v.left) ?? 0,
    ad: v.ad === true,
    stake: Math.min(STAKE_TOP, count(v.stake) ?? 0),
    back: typeof v.back === 'number' && v.back >= 1 && v.back <= BACK ? v.back : undefined,
    cash: count(v.cash) ?? 0,
    pts: count(v.pts) ?? 0,
  });
}

function bestOf(v: unknown): Rally['best'] {
  if (!isRec(v) || !Array.isArray(v.top)) return { w: 0, top: [] };
  const top = v.top.flatMap((b): Best[] => {
    if (!isRec(b)) return [];
    const [pts, lv, n] = [count(b.pts), count(b.lv), count(b.n)];
    return pts === null || !lv || lv > LEVELS || n === null || n > STAGES ? [] : [{ pts, lv, n }];
  });
  return { w: count(v.w) ?? 0, top: top.sort((a, b) => b.pts - a.pts).slice(0, KEEP) };
}

/** The part, checked and ready to be written to. */
export function rallyOf(save: Save | LabSave): Rally {
  const p = part(save as Save, 'rally');
  p.clear = Math.min(LEVELS, count(p.clear) ?? 0);
  p.run = runOf(p.run, p.clear as number);
  p.best = bestOf(p.best);
  return p as unknown as Rally;
}

/** An offer waits: nothing is ridden before one of the three is taken. */
export const picking = (r: Run): boolean => r.picks.length < r.at && r.at < STAGES && r.slips > 0;
/** Every slip is gone. The ad brings one back, once; or it ends here. */
export const dry = (r: Run): boolean => r.slips === 0;
