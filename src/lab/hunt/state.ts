// G21: the hunt's part of the save. Every field is checked each time it is read, and one that came in broken costs
// itself only. Who is hunted is not in here: the week says it (./table.ts).

import type { Save } from '../../meta';
import { count, part } from '../core/state';
import { KEEP, LINES } from './table';

export interface Hunt {
  /** The week it stands in (src/weekly.ts `weekOf`); 0: never turned. */
  w: number;
  /** The level of the week's boss, from 1, and whether the week before raised it. */
  lv: number;
  up: boolean;
  /** The week's best runs, the best first, and how many there were in all. */
  top: number[];
  n: number;
  /** How many of the week's lines are paid. */
  got: number;
  /** The weeks gone by that had a run in them, and how many lines each has been paid: wherever the clock goes, no
   *  line pays twice and no week raises the level twice. */
  old: [w: number, got: number][];
}

/** Two years of weeks. */
const OLD = 104;

const lines = (v: unknown): number => Math.min(count(v) ?? 0, LINES.length);

function oldOf(v: unknown): [number, number][] {
  const out: [number, number][] = [];
  for (const o of Array.isArray(v) ? v : []) {
    const w = Array.isArray(o) ? count(o[0]) : null;
    if (w !== null) out.push([w, lines(o[1])]);
  }
  return out.slice(-OLD);
}

/** The save's hunt, checked, and the same object every time. */
export function huntOf(save: Pick<Save, 'lab'>): Hunt {
  const r = part(save as Save, 'hunt');
  const top = (Array.isArray(r.top) ? r.top : [])
    .map(count)
    .filter((n): n is number => n !== null)
    .sort((a, b) => b - a)
    .slice(0, KEEP);
  return Object.assign(r, {
    w: count(r.w) ?? 0,
    lv: Math.max(1, count(r.lv) ?? 1),
    up: r.up === true,
    top,
    n: Math.max(count(r.n) ?? 0, top.length),
    got: lines(r.got),
    old: oldOf(r.old),
  });
}

export const sumOf = (p: Pick<Hunt, 'top'>): number => p.top.reduce((a, b) => a + b, 0);
