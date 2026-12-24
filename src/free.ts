// The free race: the player picks the track instead of the cup picking it, and backs themselves with a
// stake on where they will finish. Nothing in the career moves -- no cup points, no promotion, no races
// count, no dailies, no achievements, no feud -- so the only thing on the line is the stake.
// 3.3.69: until this there was no way at all to decide which of the fifteen stages to ride; the cup said
// where you went, and a stage you liked was gone the moment its cup was won.

import { PRIZE } from './sim/config';
import * as L from './sim/ladder';
import { NEW_ROADS, OLD_ROADS } from './sim/roads';
import type { World } from './sim/world';
import type { Mutator } from './sim/fun';
import type { WeaponKind } from './sim/config';
import type { Save } from './meta';
import { isOpen } from './opens';
import { reached } from './garageRules';
import { stageLabel, stageName } from './names';
import { rebornPay } from './career';
import type { DayOut } from './tomorrow';
import type { LabEnd } from './lab/core/run';
import type { SimEvent, WorldOpts } from './sim/types';
import type { SideCtx } from './sideRaces';

/** A track the player can ride: a division of a season they have been in. */
export interface Scene {
  div: number;
  tier: number;
  /** G18a: a licence class's road, by its id (src/sim/roads.ts), ridden at the division's own pace. */
  road?: number;
  name: string;
  /** The stage's purse, against which the odds are set. */
  prize: number;
  /** The odds the stake is paid at here, 1 at most (`freeOdds`). */
  edge: number;
  /** This is the stage the cup is at. */
  here: boolean;
}

/** A picked track and what was staked on it. */
export interface Free {
  div: number;
  tier: number;
  /** The track's own road, when it is not the division's (Scene.road). */
  road?: number;
  stake: number;
  /** S14: ridden on this week's theme (the weekly mutator), from the week page. */
  mut?: Mutator;
  /** T11: a run of the week's event (src/events.ts): its week, its track and the rules on top of `mut`. */
  ev?: FreeEvent;
  /** G12: a stage of a rally. It brings its own road, rules and settlement, from its own chunk. */
  rally?: RallyRide;
}

/** What the race asks a rally stage (src/lab/rally/flow.ts). */
export interface RallyRide {
  /** For the race's pill. */
  readonly name: string;
  /** G20: who the seven are when they are not the road's own, by rider id less one, for their tags. */
  readonly foes?: readonly string[];
  opts(save: Save, length?: number): WorldOpts;
  done(c: SideCtx, w: World, falls: number): void;
  /** The pause menu's restart. */
  again(c: SideCtx): void;
  /** G19: a tower floor's condition, on the plate in the place of the mutator's name. */
  readonly rule?: string;
  /** G19: what happens in the race, as the picture comes to it. True: `name` says something new. */
  note?(e: SimEvent, w: World): boolean;
}

/** G12: start a race picked on a page, over the title or over the results; false: not now. The director fills it. */
export const freeHook: { go?: (f: Free) => boolean } = {};

/** What an event run adds to a free race; all of it things the race already knows how to do. */
export interface FreeEvent {
  w: number;
  /** The rule set's id (src/events.ts RECIPES), for its name. */
  id: string;
  /** Its name in the player's language, for the race's pill: the page that starts the run has the late words loaded, the race does not. */
  name: string;
  seed: number;
  boss: boolean;
  weapon?: WeaponKind;
  wingman: boolean;
}

/** Free races open as the security shift does: with the first cup over, there is both a track to pick
 *  and cash to stake. */
export const freeOpen = (save: Save): boolean => isOpen(save, 'free');

/** The purse of the stage the career is on: the yardstick for every other stage's odds. */
export const careerPrize = (save: Save): number => L.stage(save.div, save.tier, save.endless).prize;

/**
 * A stage below the one the career is on pays its share and no more: its purse against the career's.
 * Without this the first meadow would be the whole game's safest bet -- a field the player outgrew ten
 * divisions ago, paying the same 1.8x as the cup they can barely hold a place in.
 */
export const freeEdge = (prize: number, at: number): number => Math.round(Math.min(1, prize / at) * 10) / 10;

/** A win pays this much of its odds once the ride has outgrown the track by OUTGROWN: the stake, and no more. */
const EVEN = 5 / 9; // 1 / FREE_BACK[0]
const FULL = 0.6;
const OUTGROWN = 1.3;

/**
 * What is left of the odds with a ride `r` times what the track asks (§3.3.215): all of them up to FULL, then evenly
 * less, to the stake alone at OUTGROWN. Set so that a bot in just the gear a stage asks (`careerGear`) gets less
 * back than it puts up, at any of the fifteen; what it was measured on is in the round's log.
 */
export const easeOf = (r: number): number => 1 - (1 - EVEN) * Math.max(0, Math.min(1, (r - FULL) / (OUTGROWN - FULL)));

/** A garage in m/s of top speed over the first ride's: a free race takes nothing of the lab's (src/raceOpts.ts), so
 *  its "power" is the ride and the engine. One is added to both sides, for a first stage that asks for none. */
const pace = (vehicle: number, top: number): number => 1 + L.VEHICLES[vehicle].top + top * L.UPGRADE_STEP.top;

/** The odds a stake is paid at on a track: its purse against that of the furthest division reached (not the one
 *  picked for the next cup, which the garage moves back at will), and the ride against what the track asks. */
export function freeOdds(save: Save, s: Pick<Free, 'div' | 'tier' | 'road'>): number {
  const plus = s.tier < save.tier ? 0 : save.endless;
  const asks = L.careerGear(s.div, s.tier);
  return (
    freeEdge(L.stage(s.div, s.tier, plus, 0, s.road).prize, L.stage(reached(save), save.tier, save.endless).prize) *
    easeOf(pace(save.garage.cur, save.up.top) / (pace(asks.vehicle, asks.up.top) + plus * L.ENDLESS.top))
  );
}

/** Every track open to the player: all of an earlier season, and this one as far as they have got; and in each of
 *  those seasons the roads the licence has brought so far (G18a), from the harbour in class C to the proving ground in SS (G18b). */
export function scenes(save: Save): Scene[] {
  const out: Scene[] = [];
  for (let tier = 0; tier <= save.tier; tier++) {
    const last = tier < save.tier ? L.DIVISIONS.length - 1 : reached(save);
    for (let div = 0; div <= last; div++) {
      const st = L.stage(div, tier, tier === save.tier ? save.endless : 0);
      out.push({
        div,
        tier,
        name: stageName(div, tier, tier === save.tier ? save.endless : 0),
        prize: st.prize,
        edge: freeOdds(save, { div, tier }),
        here: tier === save.tier && div === save.div,
      });
    }
    const plus = tier === save.tier ? save.endless : 0;
    for (let i = 0; i < Math.min(NEW_ROADS.length, save.reborn); i++) {
      const road = OLD_ROADS + i;
      const { prize } = L.stage(0, tier, plus, 0, road);
      out.push({
        div: 0,
        tier,
        road,
        name: stageName(0, tier, plus, 0, road),
        prize,
        edge: freeOdds(save, { div: 0, tier, road }),
        here: false,
      });
    }
  }
  return out;
}

/** The share of the player's cash each stake is, and the least one worth taking. The small one is a
 *  cheap ticket back to a track the player liked; the big one is a real bet, never the whole purse. */
export const STAKES = [0.02, 0.1, 0.25];
export const STAKE_MIN = 100;

/** The three stakes on offer, in cash: a share of what the player has, so the bet keeps up with the
 *  career without ever being the whole of it. */
export const stakes = (cash: number): number[] =>
  STAKES.map((p) => Math.max(STAKE_MIN, Math.round((cash * p) / 100) * 100)).filter(
    (s, i, a) => s <= cash && a.indexOf(s) === i,
  );

/** First place's prize money at the furthest division reached this season, in the player's class. */
export const purseOf = (save: Save): number =>
  Math.round(PRIZE[0] * L.stage(reached(save), save.tier, save.endless).prize * rebornPay(save.reborn));

/** The most a free race takes, in those prizes. A share of the cash alone had no end: twenty wins in a row were
 *  worth thirty-eight times the money, whatever the career paid (§3.3.215). */
export const STAKE_TOP = 1.5;

/** The stakes a free race offers: of the cash, or of as much of it as makes the biggest one STAKE_TOP prizes. */
export const freeStakes = (save: Save): number[] =>
  stakes(Math.min(save.cash, (STAKE_TOP * purseOf(save)) / STAKES[STAKES.length - 1]));

/** What a place gives back, as a multiple of the stake. Below third the stake is gone. */
export const FREE_BACK = [1.8, 1.1, 0.7];

/** What a place pays back out of a stake, at a stage's odds. */
export const freePay = (stake: number, place: number, edge: number): number =>
  Math.round((stake * (FREE_BACK[place - 1] ?? 0) * edge) / 10) * 10;

export interface FreeResult {
  place: number;
  stake: number;
  /** What came back: 0 below third, so the whole stake is lost. */
  paid: number;
  name: string;
  kos: number;
  time: number;
  /** S19: the day's races and tomorrow's gift (src/tomorrow.ts). */
  day?: DayOut;
  /** G01: what the crash lab made of the race, once it has settled it (src/lab/core/run.ts). */
  lab?: Promise<LabEnd | null>;
}

/** Pay a free race's stake back into the save. The stake itself went when the race started. */
export function settleFree(save: Save, w: World, f: Free): FreeResult {
  const paid = freePay(f.stake, w.player.place, freeOdds(save, f));
  save.cash += paid;
  return { place: w.player.place, stake: f.stake, paid, name: stageLabel(w.div, w.divIndex), kos: w.kos, time: w.time };
}
