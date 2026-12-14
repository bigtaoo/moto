// T11 (§3.3.134): the progress track. One period is four UTC weeks (src/live.ts `seasonOf`); races, the day's
// challenges, the week's tasks and the event's runs fill it; every one of its 30 tiers has something on it --
// cash that keeps up with the career (`dayMult`), show money every fifth tier, and on the last a paint only
// that period gives. Free for everyone, with nothing to buy (decision E5). What is left unclaimed when the
// period turns is gone: src/live.ts starts the next period afresh.

import { weekEnd } from './weekly';
import { rows } from './daily';
import { weekRows } from './weekly';
import { isOpen } from './opens';
import { give, owns, TRACK_PAINTS, type Look } from './wardrobe';
import { liveOf, type Live, type Track } from './live';
import type { Save } from './meta';
import type { Col } from './col';

export const SEASON_WEEKS = 4;
export const TIERS = 30;
export const TIER_PTS = 100;

/** What fills the track: a race of any kind, a day's challenge, a week's task, an event run (on top of its race). */
export const PTS = { race: 10, daily: 20, week: 40, event: 10 } as const;

/** Show money on every fifth tier but the last. */
export const TRACK_SHOW: Readonly<Record<number, number>> = { 5: 300, 10: 500, 15: 800, 20: 1100, 25: 1500 };
/** The cash on every other tier, before the day multiplier: rising along the track. */
export const trackCash = (n: number): number => 150 + 10 * n;
/** What the last tier gives instead of its paint, should that paint be owned already (the pool came round). */
export const LOOK_SHOW = 3000;

/** When period `s` ends (the Monday 00:00 UTC after its fourth week). */
export const seasonEnd = (s: number): number => weekEnd(s * SEASON_WEEKS + SEASON_WEEKS - 1);

/** The paint period `s` gives on its last tier. */
export const seasonLook = (s: number): Look => ({ k: 'paint', i: TRACK_PAINTS[s % TRACK_PAINTS.length] });

export type Reward = { kind: 'cash'; n: number } | { kind: 'show'; n: number } | { kind: 'look'; look: Look };

/** What tier `n` (1..30) of period `s` gives; `mult` is the day multiplier of the stage the career is on. */
export function rewardAt(n: number, s: number, mult: number): Reward {
  if (n === TIERS) return { kind: 'look', look: seasonLook(s) };
  const show = TRACK_SHOW[n];
  if (show) return { kind: 'show', n: show };
  return { kind: 'cash', n: Math.round((trackCash(n) * mult) / 10) * 10 };
}

/** The tiers reached with `pts` points. */
export const reached = (pts: number): number => Math.min(TIERS, Math.floor(pts / TIER_PTS));

/** Tiers reached and not yet claimed. */
export const claimable = (t: Track): number => Math.max(0, reached(t.pts) - t.got);

export interface Claimed {
  tiers: number;
  cash: number;
  show: number;
  look: Look | null;
}

/** Claim every tier reached: the cash and show money go into the save, the paint into the wardrobe. */
export function claimAll(save: Save, l: Live, mult: number): Claimed {
  const out: Claimed = { tiers: 0, cash: 0, show: 0, look: null };
  const t = l.trk;
  const to = reached(t.pts);
  for (let n = t.got + 1; n <= to; n++) {
    const r = rewardAt(n, t.s, mult);
    if (r.kind === 'cash') out.cash += r.n;
    else if (r.kind === 'show') out.show += r.n;
    else if (owns(save, r.look)) out.show += LOOK_SHOW;
    else {
      give(save, r.look);
      out.look = r.look;
    }
    out.tiers++;
  }
  t.got = to;
  save.cash += out.cash;
  save.show += out.show;
  return out;
}

/** Add points to the track, if the track is open. */
export function addPts(save: Save, l: Live, n: number): void {
  if (isOpen(save, 'track')) l.trk.pts += n;
}

/**
 * Count a finished race of any kind (src/raceTally.ts): its points, and the day's challenges and the week's
 * tasks finished since the track last looked -- counted from the save rather than told, so a task an ad
 * finished (src/adSlots.ts) counts at the next race too. Returns the points added.
 */
export function trackRace(save: Save, c: Col, now: number): number {
  const l = liveOf(save, now);
  const t = l.trk;
  const dn = rows(save.daily).filter((r) => r.done).length;
  const wn = weekRows(c.wk).filter((r) => r.done).length;
  const daily = save.daily.day === t.dk ? Math.max(0, dn - t.dn) : dn;
  const week = c.wk.week === t.wk ? Math.max(0, wn - t.wn) : wn;
  t.dk = save.daily.day;
  t.dn = dn;
  t.wk = c.wk.week;
  t.wn = wn;
  if (!isOpen(save, 'track')) return 0;
  const n = PTS.race + daily * PTS.daily + week * PTS.week;
  t.pts += n;
  return n;
}
