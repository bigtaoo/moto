// S16 (§3.3.113): the rewarded ads off the race -- swap a daily challenge, move a weekly task a step, a
// free tune-up level, a test ride on a ride not bought yet. Every one goes through src/platform.ts
// `showRewarded`, pays only on `rewarded`, and has a cap a day. The buttons are only drawn while
// `slotOpen` says so: no ads, or the day's cap spent, and the button is not there at all -- never a
// greyed one. Lazy: the garage, the week page and the daily page each pull it in when they open.

import { showRewarded, rewardedReady } from './platform';
import * as tele from './telemetry';
import * as funnel from './funnel';
import { storeSave, type Save } from './meta';
import { today, dailyFor, kindsOf, GOALS, type Kind } from './daily';
import { stepWeek, weekRows, type WeekOutcome } from './weekly';
import { colOf } from './col';
import { dayMult } from './rewards';
import { stage, VEHICLES } from './sim/ladder';
import { TUNE_MAX } from './tune';
import { rideState, type UpKey } from './garageRules';

export type Slot = 'daily_swap' | 'week_step' | 'free_tune' | 'test_ride' | 'streak_mend';
/** How many of each a UTC day. */
export const CAP: Record<Slot, number> = { daily_swap: 1, week_step: 1, free_tune: 2, test_ride: 1, streak_mend: 1 };

/** The day's count, in `save.mon.ads`; a new day starts it afresh. */
interface Ads {
  day: number;
  n: Partial<Record<Slot, number>>;
}
function adsOf(save: Save, day = today()): Ads {
  const a = save.mon.ads as Ads | undefined;
  return a && a.day === day && a.n && typeof a.n === 'object' ? a : { day, n: {} };
}

/** How many of `slot` the player has had today. */
export const usedToday = (save: Save, slot: Slot): number => adsOf(save).n[slot] ?? 0;

/** Whether to draw `slot`'s button at all: an ad can be shown and today's cap is not spent. */
export const slotOpen = (save: Save, slot: Slot): boolean => rewardedReady() && usedToday(save, slot) < CAP[slot];

/** `ad_offer` once a session per slot: a page redraws after every tap, and an offer is an offer. */
const offered = new Set<Slot>();
export function offer(slot: Slot): void {
  if (offered.has(slot)) return;
  offered.add(slot);
  tele.adOffer(slot);
}

/**
 * Show the ad for `slot` and, if it paid out, `grant` the reward, count it and save. Resolves whether the
 * player got it. Never rejects: an ad that fails, is closed early, times out or cannot be shown changes
 * nothing, and the caller just redraws.
 */
export async function watch(save: Save, slot: Slot, grant: () => boolean): Promise<boolean> {
  if (!slotOpen(save, slot)) return false;
  const ok = await showRewarded(slot).catch(() => false);
  if (!ok) return false;
  const a = adsOf(save);
  if ((a.n[slot] ?? 0) >= CAP[slot] || !grant()) return false;
  a.n[slot] = (a.n[slot] ?? 0) + 1;
  save.mon.ads = a;
  storeSave(save);
  return true;
}

const POOL = Object.keys(GOALS) as Kind[];

/** Swap today's challenge `i` (not one already done) for one of the kinds the day does not have. */
export function swapDaily(save: Save, i: number): boolean {
  const d = dailyFor(save.daily, today());
  const kinds = [...kindsOf(d)];
  if (!kinds[i] || (d.prog[i] ?? 0) >= GOALS[kinds[i]]) return false;
  const pool = POOL.filter((k) => !kinds.includes(k));
  kinds[i] = pool[(d.day + i) % pool.length];
  d.kinds = kinds;
  d.prog[i] = 0;
  save.daily = d;
  return true;
}

/** Move weekly task `i` one step and pay what that finished, as src/raceTally.ts does after a race. */
export function stepTask(save: Save, i: number): WeekOutcome | null {
  const c = colOf(save);
  const out = stepWeek(c.wk, i, dayMult(stage(save.div, save.tier, save.endless).prize), save);
  if (!out) return null;
  c.n.tasks += out.done.length;
  save.cash += out.cash;
  save.show += out.show;
  const doneN = weekRows(c.wk).filter((x) => x.done).length;
  for (const kind of out.done) funnel.event('week_done', { kind, done: doneN });
  if (out.prize || out.show) funnel.event('week_prize', { look: out.prize ? `${out.prize.k}${out.prize.i}` : 'show' });
  return out;
}

/** One tune-up level on `k` for nothing, for the next race, as a bought one would be. */
export function freeTune(save: Save, k: UpKey): boolean {
  if (save.tune[k] >= TUNE_MAX) return false;
  save.tune[k]++;
  return true;
}

/** Lend ride `v` for the cup's next race (src/raceOpts.ts reads it, src/career.ts settles it). */
export function lendRide(save: Save, v: number): boolean {
  if (!VEHICLES[v] || rideState(save, v) !== 'buy') return false;
  save.mon.trial = v;
  return true;
}

/** The ride lent for the next race, if any. */
export const trialRide = (save: Save): number | null => (typeof save.mon.trial === 'number' ? save.mon.trial : null);
