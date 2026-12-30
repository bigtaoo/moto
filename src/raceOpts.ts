// What a race is made of, from the save and which of the four modes is being ridden: the cup's next race,
// a security shift (src/shift.ts), a free race the player picked (src/free.ts) or the daily challenge
// (src/dailyRace.ts). Lifted out of main.ts in 3.3.69, where the modes no longer fitted on one line each.

import { cupRaces, isFinale } from './cup';
import { fitted } from './tune';
import { raceMutator, standing } from './sim/fun';
import { CLASS_RULES } from './sim/roads';
import { dailyOpts } from './dailyDay';
import { VEHICLES } from './sim/ladder';
import { today } from './daily';
import type { WorldOpts } from './sim/types';
import type { Save } from './meta';
import type { Free, FreeEvent } from './free';
import { gameNow } from './clock';
import type { OverScreens } from './app/overScreens';

/** The most heat a bribed race can reach (LAW.HEAT): T07 made it none, so every fine is the no-star one and the buggies never come sooner or keener for a fight. */
export const PIT_HEAT = 0;

/** Races before the crash lab counts for anything: they are the tutorial's. §3.3.273: 4 before; the star a new player
 *  fits after race 2 is ridden with in race 3. */
export const LAB_FROM = 2;

/** What the crash lab puts into a race of the career (G03): the player's numbers and the rivals' class. */
export type LabBlock = Pick<WorldOpts, 'build' | 'cls' | 'arms' | 'mate'>;

/** G17: what the lab is told of the race it is asked about. */
export interface RaceIn {
  /** A security shift, which takes no packed weapon along. */
  chase: boolean;
  /** The ride ridden, by its number in VEHICLES: a lent one (src/adSlots.ts) is not the one in the garage. */
  ride: number;
}

/**
 * Filled in by the crash lab once its chunk and its departments' rules are here (src/app/overScreens.ts `lab`).
 * Until then, and while there is nothing to put in, a race is the one without a lab. `tier`: the season raced.
 * `over`: what a page of the lab leaves its place through (G10, src/onward.ts). `fields`: what every telemetry event says of it (§3.3.209),
 * or with `start` what a race's first one says of its rivals besides (§3.3.219).
 */
export const labHook: {
  block?: (save: Save, tier: number, race: RaceIn) => LabBlock | null;
  over?: OverScreens;
  fields?: (save: Save, start?: boolean) => Record<string, number>;
} = {};

/** `n`: which shift or free race of this session it is, so each gets a seed of its own. */
export interface RaceMode {
  chase: boolean;
  free: Free | null;
  /** Today's daily challenge (src/dailyRace.ts), which takes nothing at all from the save. */
  daily?: boolean;
  n: number;
  length?: number;
}

/** An event run: the career's stage and garage, the week's track, and the event's boss, weapon or teammate. */
function eventOpts(save: Save, m: RaceMode, ev: FreeEvent): WorldOpts {
  const f = m.free as Free;
  return {
    seed: ev.seed,
    chase: false,
    upgrades: fitted(save, true),
    grudges: [],
    length: m.length,
    div: f.div,
    tier: f.tier,
    endless: f.tier < save.tier ? 0 : save.endless,
    rookie: -1,
    vehicle: save.garage.cur,
    weapon: ev.weapon,
    boss: ev.boss,
    mutator: f.mut,
    wingman: ev.wingman,
  };
}

/** The ride of the cup's next race. S16: one the player watched an ad to try (src/adSlots.ts) comes before the
 *  garage's. */
export function rideOf(save: Save): number {
  const trial = save.mon.trial;
  return typeof trial === 'number' && VEHICLES[trial] ? trial : save.garage.cur;
}

/**
 * G18b: the licence class's rules that are a race's options rather than the sim's own to turn on (roads.ts
 * CLASS_RULES): a second boss in a cup's last race, though not in a cup of one -- the exam and the skip have one
 * examiner -- and a mutator in every race. `n`: which shift of the evening it is.
 */
function classTwists(save: Save, cls: number, chase: boolean, n: number): Partial<WorldOpts> {
  const { two, twist } = CLASS_RULES[cls];
  return {
    ...(two && !chase && isFinale(save.cup) && cupRaces(save.cup) > 1 ? { twin: true } : null),
    ...(twist ? { mutator: standing(chase ? n : save.cup.race, gameNow(), chase) } : null),
  };
}

/**
 * §3.3.209: a race of the career built without the lab's rules, which should have had them (src/app/overScreens.ts
 * `rules` waited, and they did not come). It is a class-D road ridden on nothing the lab has built, so it is paid
 * at class D too (src/career.ts) and is nobody's exam.
 */
export const bare = (save: Save, m: RaceMode): boolean =>
  !m.free && !m.daily && save.races >= LAB_FROM && !labHook.block;

export function raceOpts(save: Save, m: RaceMode): WorldOpts {
  // the day's race is built from the day and nothing else: the same race for everyone who rides it
  if (m.daily) return { ...dailyOpts(today()), length: m.length };
  // a shift and a free race are both beside the career: no feuds, no weapon waiting for the next race,
  // no cup finale and no mutator. A free race is the stage the player picked instead of the cup's.
  // S14: except a free race on the week's theme, which rides that week's mutator.
  const side = m.chase || m.free !== null;
  const seed = ((save.races * 7919 + 17) % 99991) + 1;
  const nem = side ? null : save.feud.nemesis;
  // T11: an event run (src/events.ts) is a free race with the event's own track and rules
  if (m.free?.rally) return m.free.rally.opts(save, m.length); // G12
  const ev = m.free?.ev;
  if (ev) return eventOpts(save, m, ev);
  const ride = side ? save.garage.cur : rideOf(save);
  // G03: the cup and the shift ride on what the lab has built. A free race does not: friends dare each other
  // on its road (src/dare.ts), so it is the same for everyone, as the daily and the event board are
  const block = m.free ? null : labHook.block?.(save, save.tier, { chase: m.chase, ride });
  return {
    seed: m.chase ? seed + 5003 * m.n : m.free ? seed + 7919 * m.n : seed,
    chase: m.chase,
    upgrades: fitted(save, side),
    grudges: side ? [] : save.grudges,
    length: m.length,
    div: m.free ? m.free.div : save.div,
    tier: m.free ? m.free.tier : save.tier,
    ...(m.free?.road === undefined ? null : { road: m.free.road }),
    // the "+N" levels past the career belong to its own top stage, not to a season ridden back through
    // G10: nor to the licence exam, whose rivals are the next class's (a cup of one race)
    endless: (m.free && m.free.tier < save.tier) || (!side && cupRaces(save.cup) === 1) ? 0 : save.endless,
    rookie: side ? -1 : save.races,
    vehicle: ride,
    nemesis: nem?.id,
    weapon: side ? undefined : (save.carry ?? undefined),
    // the licence office marks a race of its own by its examiner: a bare one has none, and is not marked
    boss: !side && isFinale(save.cup) && !(cupRaces(save.cup) === 1 && bare(save, m)),
    mutator: m.free?.mut ?? (side ? undefined : raceMutator(save.cup.race, save.races, gameNow())),
    // the pit's bribe and teammate (src/pit.ts) are bought for the cup's next race, and only it
    heatCap: !side && save.pit.bribe ? PIT_HEAT : undefined,
    wingman: !side && save.pit.mate === true,
    ...block,
    ...(block?.cls ? classTwists(save, block.cls, m.chase, m.n) : null),
  };
}
