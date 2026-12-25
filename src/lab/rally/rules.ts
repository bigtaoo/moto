// G12: the rally's rules (docs/养成系统方案.md §6.2): setting off, a stage finished or left, a mod picked, a slip bought
// back with an ad, the end. The page (src/view/lab/rallyPage.ts) only calls these; nothing here stores the save.

import { labAdLeft } from '../../adCap';
import { rebornPay } from '../../career';
import { gameNow, holding } from '../../clock';
import { stakes } from '../../free';
import { event } from '../../funnel';
import type { Save } from '../../meta';
import { PRIZE } from '../../sim/config';
import * as L from '../../sim/ladder';
import { weekOf } from '../../weekly';
import type { Add, LabSave, Rules } from '../core/dept';
import { power } from '../core/power';
import { lab } from '../core/run';
import { hasPart } from '../core/state';
import { give, spend } from '../core/wallet';
import { grant } from '../gear/grant';
import type { Piece, Rng } from '../gear/piece';
import { deal } from './deal';
import { fitOf, modAt } from './mods';
import { curseOf } from './ride';
import { routeOf } from './route';
import { dry, picking, type Rally, rallyOf, type Run } from './run';
import * as T from './table';

/** What a stage pays a place, before the career's own class: the stage's purse at the level's class. */
export function stagePay(r: Run, div: number, place: number): number {
  const { cls, tier } = T.cellOf(r.lv);
  const purse = (PRIZE[place - 1] ?? 0) * L.stage(div, tier).prize * rebornPay(cls) * T.PAY;
  return Math.round((purse * fitOf(r.picks).purse) / 1000) * (curseOf(r) ? T.CURSED : 1);
}

/** Set off at level `lv`, with `stake` on clearing it. False: a run is under way, or it cannot be. */
export function start(save: Save, lv: number, stake: number, now: number, rng: Rng = Math.random): boolean {
  const p = rallyOf(save);
  if (p.run || lv < 1 || lv > Math.min(T.LEVELS, p.clear + 1)) return false;
  // a level cleared before is sure money for whoever has outgrown it
  if (stake && (lv <= p.clear || !stakes(save.cash).includes(stake) || stake > T.STAKE_TOP)) return false;
  if (stake && !spend(save, { cash: stake }, 'rally.stake')) return false;
  // bests of a week still to come (a clock put back) would keep this run out
  if (p.best.w > weekOf(now)) p.best = { w: 0, top: [] };
  p.run = {
    lv,
    w: weekOf(now),
    held: holding() || undefined,
    seed: Math.floor(rng() * 1e9),
    at: 0,
    slips: T.SLIPS,
    wear: 0,
    picks: [],
    offer: [],
    on: false,
    left: 0,
    ad: false,
    stake,
    cash: 0,
    pts: 0,
  };
  event('rally_start', { lv, stake, clear: p.clear });
  return true;
}

/** The three on offer, dealt the first time they are asked for; null: none is due. */
export function offerOf(save: Save, adds: readonly Add[]): number[] | null {
  const { run } = rallyOf(save);
  if (!run || !picking(run)) return null;
  if (!run.offer.length) run.offer = deal(save, run, adds);
  return run.offer;
}

/** Take mod `i` of those on offer. */
export function pick(save: Save, i: number): boolean {
  const { run } = rallyOf(save);
  const m = modAt(i);
  if (!run || !m || !picking(run) || !run.offer.includes(i)) return false;
  event('rally_mod', {
    lv: run.lv,
    at: run.at,
    id: m.id,
    not: run.offer
      .filter((x) => x !== i)
      .map((x) => modAt(x)?.id)
      .join(),
  });
  run.picks.push(i);
  run.offer = [];
  if (m.deed === 'tape') run.wear = Math.round(run.wear * 500) / 1000;
  if (m.deed === 'slip') run.slips++;
  if (m.deed === 'crate') give(save, { boxes: { paper: 1 } }, 'rally.mod');
  return true;
}

/** How many times over the run's stake is paid, set off now: by the strongest the player has been on the way, so gear
 *  left at home for the start, or strength bought half way, does not make it sure money (§3.3.205). */
const backOf = (save: Save, r: Run, now: number): number =>
  Math.min(r.back ?? T.BACK, T.backFor(power(lab, save, now), r.lv));

/** What the run's stake comes back as, if the level is cleared. */
export const payOf = (save: Save, r: Run, now: number): number => Math.round(r.stake * backOf(save, r, now));

/** The stage is under way: from here on, not coming back for it is leaving it. */
export function setOff(save: Save, now = gameNow()): boolean {
  const { run } = rallyOf(save);
  if (!run || run.at >= T.STAGES || dry(run) || picking(run)) return false;
  run.on = true;
  run.back = backOf(save, run, now);
  return true;
}

/** Back without having finished the stage: it is ridden again. The first time is on the house. Returns whether a
 *  slip went. */
export function comeBack(save: Save): boolean {
  const { run } = rallyOf(save);
  if (!run?.on) return false;
  run.on = false;
  run.left++;
  if (run.left <= T.FREE_LEAVES) return false;
  run.slips = Math.max(0, run.slips - 1);
  return true;
}

/** A finished stage, for its card. */
export interface Done {
  /** The stage, from 0, and where it was. */
  at: number;
  div: number;
  lv: number;
  place: number;
  /** In the top three: no slip went. */
  ok: boolean;
  cash: number;
  gear: Piece[];
  /** Ridden under a curse: all of the above is double. */
  cursed: boolean;
}

export function finish(
  save: Save,
  e: { place: number; falls: number; pts: number },
  rng: Rng = Math.random,
): Done | null {
  const { run: r } = rallyOf(save);
  if (!r || r.at >= T.STAGES || picking(r) || dry(r)) return null;
  const { div } = routeOf(r.w, r.lv)[r.at];
  const cursed = curseOf(r) !== undefined;
  const ok = e.place >= 1 && e.place <= T.OK;
  const cash = stagePay(r, div, e.place);
  if (cash) give(save, { cash }, 'rally.stage');
  r.cash += cash;
  r.pts += Math.round(Math.max(0, e.pts) * (1 + T.PER_LEVEL * (r.lv - 1)));
  r.wear = Math.min(1, Math.round((r.wear + Math.max(0, e.falls) * T.DENT) * 1000) / 1000);
  if (!ok) r.slips--;
  const at = r.at++;
  r.on = false;
  // a stage in the top three only, as the page says (§3.3.205): not for one left, crashed or trailed in
  const gear =
    ok && T.GEAR_AT.includes(r.at) ? grant(save, cursed ? T.CURSED : 1, T.cellOf(r.lv).cls, 'rally.stage', rng) : [];
  return { at, div, lv: r.lv, place: e.place, ok, cash, gear, cursed };
}

/** The ad has been watched: one slip back, once a run. The page counts the ad (src/view/lab/labAd.ts). */
export const canSave = (save: Save): boolean => {
  const { run } = rallyOf(save);
  return !!run && dry(run) && !run.ad && labAdLeft(save, 'rally_card');
};
export function revive(save: Save): boolean {
  const { run } = rallyOf(save);
  if (!run || !canSave(save)) return false;
  run.ad = true;
  run.slips = 1;
  return true;
}

/** A run that is over, for its card. */
export interface Over {
  lv: number;
  won: boolean;
  /** The level had not been cleared before. */
  first: boolean;
  stages: number;
  /** The stages' money, and the stake's on top. */
  cash: number;
  back: number;
  pts: number;
  /** This run's place among the week's best, from 1; 0: not among them. */
  rank: number;
  /** Crates it gave. */
  iron: number;
  safe: number;
}

/** The run in the best five of the week it set out in (its route is that week's); set out on with the clock held, of
 *  the week it is by now, its first stage having let the clock go on (X04). Its place there, or 0: a newer week has
 *  runs by now, or not good enough. */
function record(p: Rally, r: Run): number {
  const w = r.held ? Math.max(r.w, weekOf(gameNow())) : r.w;
  if (!r.pts || p.best.w > w) return 0;
  if (p.best.w < w) p.best = { w, top: [] };
  const mine = { pts: r.pts, lv: r.lv, n: r.at };
  p.best.top = [...p.best.top, mine].sort((a, b) => b.pts - a.pts).slice(0, T.KEEP);
  return p.best.top.indexOf(mine) + 1;
}

/** End the run: all eight stages behind it with a slip left, or no slip left, or the player has had enough. */
export function end(save: Save): Over | null {
  const p = rallyOf(save);
  const r = p.run;
  if (!r) return null;
  const won = r.at === T.STAGES && r.slips > 0;
  const first = won && r.lv > p.clear;
  const back = won ? Math.round(r.stake * (r.back ?? T.BACK)) : 0;
  if (won) give(save, { cash: back, boxes: { iron: 1, safe: first ? 1 : 0 } }, first ? 'rally.clear' : 'rally.run');
  if (first) p.clear = r.lv;
  const rank = record(p, r);
  p.run = null;
  event('rally_end', {
    lv: r.lv,
    won: won ? 1 : 0,
    first: first ? 1 : 0,
    n: r.at,
    slips: r.slips,
    left: r.left,
    ad: r.ad ? 1 : 0,
    wear: Math.round(r.wear * 100),
    cash: r.cash,
    stake: r.stake,
    back,
    pts: r.pts,
  });
  return {
    lv: r.lv,
    won,
    first,
    stages: r.at,
    cash: r.cash,
    back,
    pts: r.pts,
    rank,
    iron: won ? 1 : 0,
    safe: first ? 1 : 0,
  };
}

/** The week's best runs, the best first; last week's are gone. */
export const bestOf = (save: Save, now: number): Rally['best']['top'] => {
  const { best } = rallyOf(save);
  return best.w === weekOf(now) ? best.top : [];
};

export const rules: Rules = {
  // nothing before it: the gear store opens with it and brings the present (docs/轮次/3.3.191-200.md §3.3.195)
  first(save: LabSave) {
    rallyOf(save);
  },
  // one of three mods is to be taken, or a won run's prizes. A stage that is only to be ridden is no dot
  // (src/lab/core/dept.ts `dot`)
  dot(save) {
    const run = hasPart(save as Save, 'rally') ? rallyOf(save).run : null;
    return run && (picking(run) || run.at >= T.STAGES) ? 1 : 0;
  },
};
