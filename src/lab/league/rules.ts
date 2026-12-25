// G20: the league's rules (docs/养成系统方案.md §6.4): a race counted, a week turned over, the board. A week turns
// over when somebody looks: at any race's settlement, or on the page. Nothing here stores the save.

import { rebornPay } from '../../career';
import { event } from '../../funnel';
import type { Save } from '../../meta';
import { PRIZE } from '../../sim/config';
import * as L from '../../sim/ladder';
import { give as giveLook, LEAGUE_PAINTS } from '../../wardrobe';
import { weekEnd, weekOf } from '../../weekly';
import type { LabSave, Rules } from '../core/dept';
import { hasPart } from '../core/state';
import { give } from '../core/wallet';
import { grant } from '../gear/grant';
import { pack, type Rng } from '../gear/piece';
import { bestSum, type Dummy, fieldOf, meetOf, ptsAt } from './field';
import { type Last, type League, leagueOf } from './state';
import { cellOf, KEEP, moveOf, PAY, prizeOf, UP } from './table';

const DAY_MS = 86_400_000;

/** A line of the board. */
export interface Line {
  place: number;
  pts: number;
  /** What it has gained since this time yesterday; the player's own is not known. */
  up: number;
  /** Null: the player. */
  dummy: Dummy | null;
  /** One of the seven in the player's next race. */
  foe: boolean;
}

/** The group as it stands at `now`, the first first. Level on points, the player is ahead; with no race yet, last. */
export function board(p: Pick<League, 'w' | 'g' | 'top' | 'n'>, now: number): Line[] {
  const { foes } = meetOf(p.w, p.g, p.n);
  const lines = fieldOf(p.w, p.g).map((dummy, i) => {
    const pts = ptsAt(dummy, p.w, now);
    return { place: 0, pts, up: pts - ptsAt(dummy, p.w, now - DAY_MS), dummy, foe: foes.includes(i) } as Line;
  });
  lines.sort((a, b) => b.pts - a.pts);
  const mine = bestSum(p.top);
  const at = p.top.length ? lines.filter((l) => l.pts > mine).length : lines.length;
  lines.splice(at, 0, { place: 0, pts: mine, up: 0, dummy: null, foe: false });
  return lines.map((l, i) => ({ ...l, place: i + 1 }));
}

/** The player's place there; 0 before the first race of the week. */
export const placeOf = (p: Pick<League, 'w' | 'g' | 'top' | 'n'>, now: number): number =>
  p.top.length ? board(p, now).findIndex((l) => !l.dummy) + 1 : 0;

/** Pay the week `p` stands in, which is over, and move the group. */
function pay(save: Save, p: League, rng: Rng): Last {
  const { w, g } = p;
  const place = placeOf(p, weekEnd(w));
  const prize = prizeOf(place);
  const gear = grant(save, prize.gear, cellOf(g).cls, 'league.week', rng);
  give(save, { boxes: prize.boxes }, 'league.week');
  const paint = place <= UP && giveLook(save, { k: 'paint', i: LEAGUE_PAINTS[g] });
  const move = moveOf(g, place);
  p.g = g + move;
  p.paid.push(w);
  const pts = bestSum(p.top);
  event('league_week', { w, g, place, pts, n: p.n, move });
  return { w, g, place, pts, move, gear: gear.map(pack), paint, seen: false };
}

/** Stand in week `w`, with no race ridden. */
const enter = (p: League, w: number): void => void Object.assign(p, { w, top: [], n: 0 });

/** Bring the league to the week of `now`. A week raced in and not paid yet is paid, once; those slept through are
 *  only passed. Returns the week's result, or null when there is none new. */
export function turn(save: Save, now: number, rng: Rng = Math.random): Last | null {
  const p = leagueOf(save);
  const w = weekOf(now);
  if (p.w === w) return null;
  // a clock put back never closes a week that is still to come
  const over = p.w < w && p.top.length > 0 && !p.paid.includes(p.w);
  if (over) p.last = pay(save, p, rng);
  enter(p, w);
  return over ? p.last : null;
}

/** What a race of group `g` pays a place: the stage's purse at the group's class. */
export function racePay(g: number, div: number, place: number): number {
  const { cls, tier } = cellOf(g);
  return Math.round((PRIZE[place - 1] ?? 0) * L.stage(div, tier).prize * rebornPay(cls) * PAY);
}

/** A finished race, for its card. */
export interface Done {
  place: number;
  cash: number;
  pts: number;
  /** Among the week's best ten: it counts. */
  counts: boolean;
  /** The place on the board before and after; 0: there was none. */
  was: number;
  is: number;
}

/**
 * Count a race. It counts for the week `w` it set out in, as a rally run and a hunt do (§3.3.205): that is the week
 * its field and its group are of. Over the turn it is counted first and the week is paid after. A week paid
 * meanwhile (another tab) stays as it was paid: the race has its money and no more. `g`: the group it was ridden in,
 * where the week turns before it is counted (./flow.ts).
 */
export function finish(
  save: Save,
  e: { w: number; g?: number; div: number; place: number; pts: number; now: number },
): Done {
  const p = leagueOf(save);
  if (p.w < e.w) turn(save, e.now);
  if (p.w < e.w) enter(p, e.w);
  const cash = racePay(e.g ?? p.g, e.div, e.place);
  if (cash) give(save, { cash }, 'league.race');
  const pts = Math.max(0, Math.round(e.pts) || 0);
  const was = placeOf(p, e.now);
  const mine = p.w === e.w;
  const counts = mine && (p.top.length < KEEP || pts > p.top[KEEP - 1]);
  if (mine) {
    p.top = [...p.top, pts].sort((a, b) => b - a).slice(0, KEEP);
    p.n++;
  }
  const is = placeOf(p, e.now);
  if (p.w < weekOf(e.now)) turn(save, e.now);
  return { place: e.place, cash, pts, counts, was, is };
}

/** The last week's result, while nobody has looked at it. */
export const unseen = (save: Save): Last | null => {
  const { last } = leagueOf(save);
  return last && !last.seen ? last : null;
};
export function see(save: Save): void {
  const { last } = leagueOf(save);
  if (last) last.seen = true;
}

export const rules: Rules = {
  first(save: LabSave) {
    leagueOf(save);
  },
  // not back to a week gone by: `f.now` is from before a held clock went on (X04, ./flow.ts)
  settle: (save, f) =>
    leagueOf(save as Save).w > weekOf(f.now) ? undefined : (turn(save as Save, f.now) ?? undefined),
  dot(save, now) {
    if (!hasPart(save as Save, 'league')) return 0;
    const p = leagueOf(save);
    const due = p.w < weekOf(now) && p.top.length > 0 && !p.paid.includes(p.w);
    return due || (p.last && !p.last.seen) ? 1 : 0;
  },
};
