// G19: the tower's part of the save: a digit for each floor cleared, its stars as bits (1 cleared, 2 few falls, 4
// enough riders down), the star crates paid and the week's ten. Checked each time it is read; what cannot be read is
// dropped from there up, never made up. A floor under way is not in it: leaving one costs nothing and gives nothing.

import type { Save } from '../../meta';
import { count, isRec, part } from '../core/state';
import type { LabSave } from '../core/dept';
import { FLOORS, STAR_STEP, WEEKLY } from './table';

export interface Tower {
  /** Floor 1 first. */
  s: string;
  /** Star crates paid. */
  got: number;
  /** The week's ten: how many are cleared, in week `w` (src/weekly.ts). */
  wk: { w: number; n: number };
  /** §3.3.206: the weeks gone by that had one cleared, and how many: wherever the clock goes, none pays twice. */
  old: [w: number, n: number][];
}

/** Two years of weeks, as the league and the hunt keep. */
export const OLD = 104;

const ten = (v: unknown): number => Math.min(WEEKLY, count(v) ?? 0);

function oldOf(v: unknown): Tower['old'] {
  const out: Tower['old'] = [];
  for (const o of Array.isArray(v) ? v : []) {
    const w = Array.isArray(o) ? count(o[0]) : null;
    if (w !== null) out.push([w, ten(o[1])]);
  }
  return out.slice(-OLD);
}

/** The part, checked and ready to be written to. */
export function towerOf(save: Save | LabSave): Tower {
  const p = part(save as Save, 'tower');
  const s = typeof p.s === 'string' ? (/^[1357]*/.exec(p.s)?.[0] ?? '') : '';
  p.s = s.slice(0, FLOORS);
  p.got = Math.min(Math.floor((FLOORS * 3) / STAR_STEP), count(p.got) ?? 0);
  const wk = isRec(p.wk) ? p.wk : {};
  p.wk = { w: count(wk.w) ?? 0, n: ten(wk.n) };
  p.old = oldOf(p.old);
  return p as unknown as Tower;
}

/** Floors cleared. */
export const cleared = (t: Tower): number => t.s.length;
export const bits = (t: Tower, no: number): number => Number(t.s[no - 1] ?? 0);
/** Stars of a floor's bits. */
export const starsIn = (b: number): number => (b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1);
export const starsOf = (t: Tower): number => [...t.s].reduce((n, c) => n + starsIn(Number(c)), 0);
/** The week's ten cleared by now; a week never begun is at none. */
export const weekly = (t: Tower, week: number): number =>
  t.wk.w === week ? t.wk.n : (t.old.find(([w]) => w === week)?.[1] ?? 0);

/** `n` of `week`'s ten are cleared; the week it leaves goes to those gone by. */
export function turn(t: Tower, week: number, n: number): void {
  if (t.wk.w !== week) {
    t.old = t.old.filter(([w]) => w !== week);
    if (t.wk.n) t.old = [...t.old, [t.wk.w, t.wk.n] as [number, number]].slice(-OLD);
  }
  t.wk = { w: week, n };
}
