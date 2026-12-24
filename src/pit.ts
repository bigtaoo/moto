// The pit (S13): services bought for the races ahead, every one of them again and again, priced off where
// the career stands. A sponsor's deal (a stake on a few races' worth of a condition), insurance (one fine or
// one dent, paid back), and the show purse's rentals (fireworks at the finish, an entrance on the start
// line, a gold nameplate for a week). The bribe and the teammate are here too: the race's side of them is
// `WorldOpts.heatCap` and `.wingman` (src/raceOpts.ts, src/sim/wingman.ts, §3.3.110).
//
// Rules only, no HTML (src/view/pitTab.ts). Not on the first screen: the garage's chunk brings it, and
// importing it is what plugs the pit into the race's settlement (career.ts `hooks.pit`).

import type { Save } from './meta';
import * as L from './sim/ladder';
import { HEAT, PATROL } from './sim/law';
import { hooks, rebornPay, type RaceSummary } from './career';
import { today } from './daily';
import { tl, loadLate } from './i18n/late';

export type DealKind = 'podium' | 'kos' | 'clean';

export interface Deal {
  kind: DealKind;
  stake: number;
  /** What it pays if it holds to the end (the stake back included). */
  pay: number;
  /** Races still to ride, of `of`. */
  left: number;
  of: number;
  /** Knockdowns so far, and how many the `kos` deal wants. */
  got: number;
  need: number;
}

/** The pit's state in the save: what is bought for the next cup race, and the week's nameplate. */
export interface Pit {
  insure?: boolean;
  fx?: boolean;
  intro?: boolean;
  /** The day (daily.ts `today`) the gold nameplate runs out on; before it, it is on. */
  plate?: number;
  deal?: Deal;
  bribe?: boolean;
  mate?: boolean;
  /** G13: a teammate was hired once; the crew has him from then on (src/lab/crew/record.ts `mateIn`). */
  hired?: boolean;
  /** Knockdowns per race, in tenths: a running mean the knockdown deal sets its target from. */
  pace?: number;
}

/** The race's side of the bribe and the teammate (`WorldOpts.heatCap`, `.wingman`) is in: S12 part 2, §3.3.110. */
export const SIM_READY = true;

/** The money a race of this career pays, more or less: the scale the cash services are priced on. */
export const paysAt = (save: Save): number =>
  L.stage(save.div, save.tier, save.endless).prize ** 0.45 * rebornPay(save.reborn);
/** The stage's purse: fines follow it one for one (sim/law.ts), so insurance does too. */
const purse = (save: Save): number => L.stage(save.div, save.tier, save.endless).prize;
const ten = (n: number) => Math.round(n / 10) * 10;
/** The most insurance pays back: one ticket at full heat, the worst single stop there is. */
export const insureCap = (save: Save): number =>
  Math.round((PATROL.ticket + HEAT.max * PATROL.ticketStar) * purse(save));
/** T07: the clean deal holds while every race's fines stay under one ticket at no heat, which only running
 *  from a buggy costs: pulling over every time keeps it, running once breaks it. */
export const cleanCap = (save: Save): number => Math.round(PATROL.ticket * purse(save));

/**
 * Prices, in the scale above (cash) or the purse (insurance and the bribe). T07 (§3.3.127) priced each off
 * what scripts/pitValue.ts measures it is worth, so each is a good buy for someone and a bad one for someone
 * else: the log has the table.
 */
export const PIT = {
  /**
   * Insurance: pays back the race's fines, up to one ticket at full heat (`insureCap`), or the wear the race
   * added if there were none. One who runs from security pays about 110x the purse a race in fines, one who
   * pulls over 25-35x: at 60x it pays for the first and not the second. It was 90, which paid for nobody.
   */
  insure: 60,
  /** The sponsor's stake, and what each deal pays back on it if it holds. */
  stake: 400,
  races: 3,
  /**
   * T07: by risk. The knockdowns are the safe one (won 71-100% of the time in the probe) and pay least,
   * a little over the stake; the podium
   * pays most and is won or lost on the player's placings; clean is a promise to pull over every time,
   * which costs places, and is all but lost to anyone who runs. Before, kos paid less than the podium at
   * the same odds and clean (no fines at all) was never once won in the probe.
   */
  deals: { podium: 2.4, kos: 1.3, clean: 2.0 } as Record<DealKind, number>,
  /**
   * The `kos` deal wants the player's own pace over its races, times kosOver (and never fewer than kosMin):
   * a fixed count was free money for a brawler (9 a race in the probe) and out of reach for a racer. Under
   * their own pace, so it is the steady bet.
   */
  kosOver: 0.8,
  kosMin: 6,
  /** The pace a save starts from before its first race, in tenths. */
  pace0: 40,
  /**
   * The bribe, times the purse like the fines it saves (it used to be 350 in the cash scale, dearer than
   * anything it could save): security never gets past `PIT_HEAT` stars for the race (src/raceOpts.ts). One who
   * runs saves about 24x the purse a race by it over the fifteen stages (noisy: the race's places move too),
   * one who pulls over about 5x; at 20 it pays for the runner in Pro and Legend and not in the first season.
   */
  bribe: 20,
  /** The teammate: worth about nothing in money (the probe), bought for the company and the knockdowns. */
  mate: 450,
  /** Show purse rentals: per race, and the nameplate per week. */
  fx: 250,
  intro: 150,
  plate: 1200,
  plateDays: 7,
};

export type Service = 'insure' | 'bribe' | 'mate' | 'fx' | 'intro' | 'plate';
/** Which purse a service is paid from. */
export const fromShow = (k: Service | 'deal'): boolean => k === 'fx' || k === 'intro' || k === 'plate';

export function price(save: Save, k: Service): number {
  if (k === 'insure' || k === 'bribe') return ten(PIT[k] * purse(save));
  return ten(PIT[k] * paysAt(save));
}
export const stakeOf = (save: Save): number => ten(PIT.stake * paysAt(save));

/** The save's pit, with anything a bad save put there cleared away. */
export function pitOf(save: Save): Pit {
  const p = save.pit;
  for (const k of ['insure', 'fx', 'intro', 'bribe', 'mate', 'hired'] as const) if (p[k] !== true) delete p[k];
  if (!Number.isInteger(p.plate) || (p.plate as number) <= 0) delete p.plate;
  if (!Number.isInteger(p.pace) || (p.pace as number) < 0) delete p.pace;
  const d = p.deal;
  if (
    d &&
    !(
      typeof d === 'object' &&
      d.kind in PIT.deals &&
      [d.stake, d.pay, d.left, d.of, d.got, d.need].every((n) => Number.isInteger(n) && n >= 0) &&
      d.left > 0
    )
  )
    delete p.deal;
  return p;
}

/** Knockdowns the `kos` deal would want if signed now. */
export const kosNeed = (save: Save): number =>
  Math.max(PIT.kosMin, Math.ceil((PIT.races * (pitOf(save).pace ?? PIT.pace0) * PIT.kosOver) / 10));

export const plateOn = (save: Save): boolean => (pitOf(save).plate ?? 0) > today();
/** What can be bought right now: on sale at all, not already on, and the purse it takes is deep enough. */
export function can(save: Save, k: Service): boolean {
  const p = pitOf(save);
  if ((k === 'bribe' || k === 'mate') && !SIM_READY) return false;
  if (k !== 'plate' && p[k]) return false;
  return (fromShow(k) ? save.show : save.cash) >= price(save, k);
}

/** Buy a service for the next cup race (the nameplate: seven more days, from today or from when it ends). */
export function buy(save: Save, k: Service): boolean {
  if (!can(save, k)) return false;
  const cost = price(save, k);
  if (fromShow(k)) save.show -= cost;
  else save.cash -= cost;
  const p = pitOf(save);
  if (k === 'plate') p.plate = Math.max(p.plate ?? 0, today()) + PIT.plateDays;
  else p[k] = true;
  if (k === 'mate') p.hired = true;
  return true;
}

/** Sign a sponsor's deal: one at a time, the stake paid now. */
export function sign(save: Save, kind: DealKind): boolean {
  const stake = stakeOf(save);
  const p = pitOf(save);
  if (p.deal || save.cash < stake || !(kind in PIT.deals)) return false;
  save.cash -= stake;
  p.deal = {
    kind,
    stake,
    pay: ten(stake * PIT.deals[kind]),
    left: PIT.races,
    of: PIT.races,
    got: 0,
    need: kind === 'kos' ? kosNeed(save) : 0,
  };
  return true;
}

export interface PitOut {
  /** The rows the results bill adds under the race's earnings, in the player's language. */
  lines: { label: string; cash: number }[];
  /** Cash paid back into the save (already added): not part of `earned`, so an ad does not double it. */
  cash: number;
  /** Fireworks at this finish. */
  fx: boolean;
}

/** One cup race settled for the pit: what was bought for it is used up, and the deal moves on a race. */
export function settlePit(save: Save, s: RaceSummary, ctx: { wearWas: number; charged: number }): PitOut | null {
  const p = pitOf(save);
  // every race moves the knockdown pace a fifth of the way towards this race's count
  p.pace = Math.round(((p.pace ?? s.kos * 10) * 4 + s.kos * 10) / 5);
  if (!p.insure && !p.fx && !p.intro && !p.deal && !p.bribe && !p.mate) return null;
  const out: PitOut = { lines: [], cash: 0, fx: p.fx === true };
  if (p.insure) {
    if (ctx.charged > 0) {
      const back = Math.min(ctx.charged, insureCap(save));
      out.cash += back;
      out.lines.push({ label: tl('pitInsFine'), cash: back });
    } else if (save.wear > ctx.wearWas) {
      save.wear = ctx.wearWas;
      out.lines.push({ label: tl('pitInsDent'), cash: 0 });
    } else out.lines.push({ label: tl('pitInsNone'), cash: 0 });
  }
  const d = p.deal;
  if (d) {
    d.left--;
    d.got += s.kos;
    const broke = (d.kind === 'podium' && s.place > 3) || (d.kind === 'clean' && s.fines >= cleanCap(save));
    if (broke || (d.left === 0 && d.got < d.need)) {
      out.lines.push({ label: tl('pitDealLost'), cash: 0 });
      delete p.deal;
    } else if (d.left === 0) {
      out.cash += d.pay;
      out.lines.push({ label: tl('pitDealPaid'), cash: d.pay });
      delete p.deal;
    } else out.lines.push({ label: tl('pitDealOn', { n: d.of - d.left, m: d.of }), cash: 0 });
  }
  for (const k of ['insure', 'fx', 'intro', 'bribe', 'mate'] as const) delete p[k];
  save.cash += out.cash;
  return out;
}

hooks.pit = settlePit;
// the settlement's lines come out in the player's language, also after a reload that never opened the garage
void loadLate();
