// S14: 23 more achievements, on top of src/rewards.ts' 17 -- tracks of two or three tiers (bronze, silver,
// gold) over lifetime counts. Lazy: judged at a race's end by src/raceTally.ts and listed in the book. They
// pay show money, not cash: the race money's curve (scripts/career.ts) stays where 3.3.109 left it, and
// the purse they pay into has the new wardrobe to spend it on. Two gold tiers also give a legendary look.

import type { Save } from './meta';
import type { Col } from './col';
import { ACHIEVEMENTS } from './rewards';
import { ASTRO, JETPACK, give, type Look } from './wardrobe';

export interface Track {
  /** Late i18n keys `a2_<id>` (name) and `ad2_<id>` (what to do, with {n}). Tier ids: `<id>1`.. */
  id: string;
  /** Targets per tier; 0 is "all" (the book's total). */
  steps: number[];
  /** Show money per tier. */
  pay: number[];
  of: (s: Save, c: Col, book: number) => number;
  /** Given with the last tier. */
  prize?: Look;
}

/**
 * T07 (§3.3.127): every last tier is now a career's worth of play: the three careers of scripts/career.ts
 * (skill 0.8, three rebuilds each, 311-483 races) all reach every one by the third rebuild, the slowest
 * of them only just. The old ones asked for 5,000 knockdowns (a career made 2,500-3,600 by then), 150 wins
 * and 100 weekly tasks -- years. The one ceiling left is the book's "all", which needs the store and the
 * weekly rewards as well; the falls stay where they were, since they come by the hundred anyway.
 */
export const TRACKS: readonly Track[] = [
  { id: 'kos', steps: [800, 1600, 2500], pay: [2500, 5000, 10000], of: (s) => s.life.kos, prize: ASTRO },
  { id: 'wins', steps: [20, 50, 90], pay: [1000, 3000, 8000], of: (s) => s.life.wins, prize: JETPACK },
  { id: 'races', steps: [50, 150, 300], pay: [800, 2500, 6000], of: (s) => s.races },
  { id: 'near', steps: [100, 400, 900], pay: [800, 2500, 6000], of: (_, c) => c.n.near },
  { id: 'shoves', steps: [100, 250, 450], pay: [800, 2500, 6000], of: (_, c) => c.n.shoves },
  { id: 'tasks', steps: [10, 20, 30], pay: [1000, 3000, 8000], of: (_, c) => c.n.tasks },
  { id: 'book', steps: [25, 50, 0], pay: [1000, 3000, 8000], of: (_, __, b) => b },
  // the slapstick one: the game puts the player on the tarmac four to eight times a race by design
  { id: 'falls', steps: [100, 500], pay: [500, 1500], of: (_, c) => c.n.falls },
];

export const ACH2_IDS: readonly string[] = TRACKS.flatMap((t) => t.steps.map((_, i) => `${t.id}${i + 1}`));

/** A tier's target: its step, or the book's total for "all". */
export const target = (t: Track, tier: number, bookAll: number): number => t.steps[tier] || bookAll;

export interface Won {
  id: string;
  show: number;
  look?: Look;
}

/** Award every tier the save now meets; pays into the show purse. `book`: entries found and in all. */
export function unlock2(save: Save, c: Col, book: { n: number; all: number }): Won[] {
  const out: Won[] = [];
  for (const t of TRACKS) {
    const v = t.of(save, c, book.n);
    t.steps.forEach((_, i) => {
      const id = `${t.id}${i + 1}`;
      if (c.ach.includes(id) || v < target(t, i, book.all)) return;
      c.ach.push(id);
      save.show += t.pay[i];
      const w: Won = { id, show: t.pay[i] };
      if (t.prize && i === t.steps.length - 1 && give(save, t.prize)) w.look = t.prize;
      out.push(w);
    });
  }
  return out;
}

/** Every achievement, old and new: what the title's tile counts against (src/rewards.ts ACH_ALL). */
export const achTotal = (): number => ACHIEVEMENTS.length + ACH2_IDS.length;
