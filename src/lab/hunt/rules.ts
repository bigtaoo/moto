// G21: the hunt's rules (docs/养成系统方案.md §6.5): a run counted, a line crossed, a week turned over. A line pays
// at the settlement of the run that crosses it; the week turns over when somebody looks -- at any race's
// settlement, or on the page -- and pays then what for any reason is still owed. Nothing here stores the save.

import { rebornPay } from '../../career';
import { event } from '../../funnel';
import type { Save } from '../../meta';
import { PRIZE } from '../../sim/config';
import * as L from '../../sim/ladder';
import { weekOf } from '../../weekly';
import { rideCard } from '../box/draw';
import type { LabSave, Rules } from '../core/dept';
import { classOf } from '../core/price';
import type { CardId } from '../core/state';
import { give } from '../core/wallet';
import { grant } from '../gear/grant';
import type { Piece, Rng } from '../gear/piece';
import { type Hunt, huntOf, sumOf } from './state';
import { bossIn, BOSSES, cellOf, floorAt, FULL, KEEP, LINES, over, PAY, PRIZES, startAt } from './table';

/** What a settlement paid for lines. */
export interface Paid {
  /** How many lines. */
  n: number;
  data: number;
  cards: { id: CardId; n: number } | null;
  gear: Piece[];
}

/** Pay the lines the week's runs are over and have not been paid for. */
function owed(save: Save, p: Hunt, rng: Rng): Paid {
  const paid: Paid = { n: 0, data: 0, cards: null, gear: [] };
  const to = over(sumOf(p));
  let [cards, gear] = [0, 0];
  for (; p.got < to; p.got++, paid.n++) {
    const z = PRIZES[p.got];
    paid.data += z.data;
    cards += z.cards;
    gear += z.gear;
  }
  if (!paid.n) return paid;
  // for the ride in use, all of them: past its last star they are for its plates, as a crate's are (§3.3.206)
  const id = rideCard(save);
  if (cards) paid.cards = { id, n: cards };
  give(save, { data: paid.data, cards: { [id]: cards } }, 'hunt.line');
  if (gear) paid.gear = grant(save, gear, cellOf(p.lv).cls, 'hunt.line', rng);
  return paid;
}

/** Bring the hunt to the week of `now`. A week with every line crossed raises the boss one level; one that was not,
 *  or was slept through, leaves it, but it is never under the first season of the player's class. */
export function turn(save: Save, now: number, rng: Rng = Math.random): Paid | null {
  const p = huntOf(save);
  const w = weekOf(now);
  if (p.w === w) return null;
  let paid: Paid | null = null;
  let up = false;
  const cls = classOf(save);
  if (!p.w) p.lv = startAt(cls, save.tier);
  else if (p.n) {
    paid = owed(save, p, rng);
    up = p.got === LINES.length && !p.old.some(([k, got]) => k === p.w && got === LINES.length);
    p.old = [...p.old.filter(([k]) => k !== p.w), [p.w, p.got]];
  }
  const lv = Math.max(p.lv + (up ? 1 : 0), floorAt(cls));
  // a clock put back finds the lines of a week it has been in still paid
  const got = p.old.find(([k]) => k === w)?.[1] ?? 0;
  Object.assign(p, { w, lv, up, top: [], n: 0, got });
  return paid?.n ? paid : null;
}

/** What a run of `score` against the boss of level `lv` pays: the stage's purse for a first place, by how much of
 *  the first line it would be. */
export function runPay(lv: number, div: number, score: number): number {
  const { cls, tier } = cellOf(lv);
  return Math.round(PRIZE[0] * L.stage(div, tier).prize * rebornPay(cls) * PAY * Math.min(1, score / FULL));
}

/** A run that is over, for its card. */
export interface Done {
  score: number;
  bars: number;
  cash: number;
  /** Among the week's best three: it counts. */
  counts: boolean;
  /** The week's sum before and after, and the lines this run crossed. */
  was: number;
  is: number;
  paid: Paid;
}

export interface Ran {
  /** The week it set off in, and the level it was ridden at. */
  w: number;
  /** It set off with the clock held: it counts for the week of `now` (./flow.ts). */
  held?: boolean;
  lv: number;
  score: number;
  bars: number;
  blows: number;
  bumps: number;
  falls: number;
}

/** Count a run. It counts for the week it set off in, which it may have outlasted: that week's boss was ridden. Set
 *  off with the clock held, it counts for the week it is, once the one gone by is settled; that week's boss pays. */
export function finish(save: Save, e: Ran, now: number, rng: Rng = Math.random): Done {
  const p = huntOf(save);
  const b = bossIn(e.w);
  const score = Math.max(0, Math.floor(e.score) || 0);
  const cash = runPay(e.lv, BOSSES[b].div, score);
  if (cash) give(save, { cash }, 'hunt.run');
  const to = e.held ? Math.max(e.w, weekOf(now)) : e.w;
  if (to > e.w) turn(save, now, rng);
  const was = sumOf(p);
  const mine = p.w === to && score > 0;
  const counts = mine && (p.top.length < KEEP || score > p.top[KEEP - 1]);
  if (mine) {
    p.top = [...p.top, score].sort((x, y) => y - x).slice(0, KEEP);
    p.n++;
  }
  const paid = owed(save, p, rng);
  const is = sumOf(p);
  event('hunt_end', {
    w: e.w,
    who: BOSSES[b].who,
    lv: e.lv,
    score,
    bars: e.bars,
    blows: e.blows,
    bumps: e.bumps,
    falls: e.falls,
    n: p.n,
    sum: is,
    lines: p.got,
    new: paid.n,
  });
  turn(save, now, rng);
  return { score, bars: e.bars, cash, counts, was, is, paid };
}

export const rules: Rules = {
  first(save: LabSave) {
    huntOf(save);
  },
  // a run of its own has turned the week already, and with the clock held `f.now` is from before it went on (X04)
  settle: (save, f) =>
    f.kind === 'hunt' && huntOf(save).w > weekOf(f.now) ? undefined : (turn(save as Save, f.now) ?? undefined),
};
