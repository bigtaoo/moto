// The career's cup: each division is a cup of a few races scored on points; the top PROMOTE in the cup's
// standings go up a division, and a season's last division crowns a champion instead. Pure functions over
// the cup, so it can be tested without the game. Split out of src/career.ts in 3.3.109.

import * as C from './sim/config';
import * as L from './sim/ladder';
import { MUTATOR } from './sim/fun';
import type { World } from './sim/world';
import { t } from './i18n';
import { riderLabel } from './names';

export const CUP_RACES = 4;
/**
 * 3.3.59: a new career's first cup is a race shorter. On the sandbox the first cup ended 10-16 minutes
 * in, past the point most sessions are over, so the cup's payoff (the podium, the bonus, the promotion)
 * landed after the player had gone. A rookie race takes about 150 s whatever its length (the player's
 * own falls set the time, not the road), so shortening the road did not move it: dropping a race does.
 */
export const FIRST_CUP = 3;
/** Cup points by finishing place. */
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
/** Cash for finishing the cup 1st/2nd/3rd, times the division's prize multiplier. */
export const CUP_BONUS = [1000, 600, 400];

export interface Cup {
  /** Races run in this cup so far. */
  race: number;
  /** Points per rider id (0 the player, 1.. the roster). */
  pts: number[];
  /** Races this cup runs to (FIRST_CUP for a new career's first one); absent in old saves: CUP_RACES. */
  of?: number;
}

export const newCup = (of = CUP_RACES): Cup => ({
  race: 0,
  pts: Array.from({ length: C.ROSTER.length + 1 }, () => 0),
  ...(of !== CUP_RACES ? { of } : {}),
});

/** A cup as a save holds it, whatever that is: never past its last race, and points only as whole numbers, 0 or
 *  more (T01). A single race's is an ordinary one, begun anew. */
export function readCup(raw: unknown): Cup {
  const r = (raw ?? {}) as Partial<Cup>;
  const cup = newCup(r.of === FIRST_CUP ? FIRST_CUP : CUP_RACES);
  if (Array.isArray(r.pts) && r.of !== 1) {
    cup.race = Math.max(0, Math.min(cupRaces(cup), Math.floor(Number(r.race) || 0)));
    r.pts.forEach((p: unknown, i) => {
      if (i < cup.pts.length && Number.isInteger(p) && (p as number) >= 0) cup.pts[i] = p as number;
    });
  }
  return cup;
}

/** How many races this cup runs to. */
export const cupRaces = (cup: Cup) => cup.of ?? CUP_RACES;

export const riderName = (id: number) => (id === 0 ? t('you') : riderLabel(C.ROSTER[id - 1]?.name ?? '?'));

/**
 * The cup's last race -- the boss race, the one the game dresses up as the finale -- scores double. On
 * flat points 3.3.49 measured the finale as a dead rubber: the player went into it already promoted in
 * 58% of cups and already out in another 5%, so only 37% of finales were still worth riding.
 */
export const FINALE_PTS = 2;

/** Is the cup's next race the double-points finale? */
export const isFinale = (cup: Cup) => cup.race === cupRaces(cup) - 1;

/** Whether the race pays the week's bigger prize. In a class with a mutator in every race (G18b) the week's own race is
 *  still the only one that does: the rest are the class's rule, not a treat. Ask before the cup moves on. */
export const purseUp = (cup: Cup, w: Pick<World, 'mutator' | 'chase'>): boolean =>
  w.mutator !== null && !w.chase && cup.race === MUTATOR.race;

/** Add one race's finishing places (per rider id; 0 or missing: did not race) to the cup. */
export function scoreRace(cup: Cup, places: number[]): void {
  const mult = isFinale(cup) ? FINALE_PTS : 1;
  for (let id = 0; id < cup.pts.length; id++) {
    const p = places[id] ?? 0;
    if (p > 0) cup.pts[id] += (POINTS[p - 1] ?? 0) * mult;
  }
  cup.race++;
}

export interface Standing {
  id: number;
  pts: number;
  rank: number;
}

/** The cup table, best first. Level on points, the player goes ahead (they earned it on the road too). */
export function standings(cup: Cup): Standing[] {
  const rows = cup.pts.map((pts, id) => ({ id, pts, rank: 0 }));
  rows.sort((a, b) => b.pts - a.pts || a.id - b.id);
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}

export const cupOver = (cup: Cup) => cup.race >= cupRaces(cup);

/**
 * 3.3.59: what the cup asks of the player next, in one line: the points between them and the places that
 * move the career on. That is the top PROMOTE, except in a season's last division, which promotes nobody:
 * there 1st takes the title, and so does the top PROMOTE once the gate is one cup away (see `endCup`).
 * `gap` 0: they are in those places. Level on points the player is ahead (see `standings`), so the gap is
 * the rider at the line's points minus theirs. Null before the cup's first race, when everyone has
 * nothing, and when the races left cannot close the gap: a target out of reach is no reason to ride on.
 */
export function cupGoal(cup: Cup, div: number, gate = 0): CupGoal | null {
  if (cup.race === 0) return null;
  const line = div >= L.DIVISIONS.length - 1 && gate + 1 < GATE_AT ? 1 : L.PROMOTE;
  const table = standings(cup);
  const me = table.find((s) => s.id === 0);
  if (!me) throw new Error('the player is not in the cup');
  if (me.rank <= line) return { gap: 0, line };
  const gap = table.filter((s) => s.id !== 0)[line - 1].pts - me.pts;
  let left = 0;
  for (let r = cup.race; r < cupRaces(cup); r++) left += POINTS[0] * (r === cupRaces(cup) - 1 ? FINALE_PTS : 1);
  return gap > left ? null : { gap, line };
}

export interface CupGoal {
  gap: number;
  /** The place the player has to be at or above: 1 or L.PROMOTE. */
  line: number;
}

/** The goal as the card says it. */
export const goalText = (g: CupGoal): string =>
  g.line === 1
    ? g.gap
      ? t('goalWin', { n: g.gap })
      : t('goalLead')
    : g.gap
      ? t('goalUp', { n: g.gap })
      : t('goalHold');

export interface CupEnd {
  rank: number;
  promoted: boolean;
  champion: boolean;
  /** Champion of a tier with another after it: on to the next season, back at the first division. */
  nextTier: boolean;
  bonus: number;
  /** This was the tier's last division, where finishing 2nd or 3rd does not promote. */
  last: boolean;
  /** Won on the second top-three cup in a row rather than outright (see `gate`). */
  onGate: boolean;
  /** Top-three cups in a row at the last division, carried to the next one (see `gate`). */
  gateNext: number;
}

/**
 * The last division of a season promotes nobody: only its champion moves the career on. Until 3.3.34 a
 * player who kept finishing 2nd there replayed the same four races forever -- scripts/career.ts had one
 * take 2nd five cups running, fifty minutes for nothing, while the card still read "top 3 go up". So the
 * second top-three cup in a row counts as a win too: `gate` carries those near misses between cups.
 */
export const GATE_AT = 2;

/** Close a finished cup: the player's rank, the bonus, and whether they go up (or won the top division). */
export function endCup(cup: Cup, div: number, tier = 0, plus = 0, gate = 0): CupEnd {
  const me = standings(cup).find((s) => s.id === 0);
  if (!me) throw new Error('the player is not in the cup');
  const rank = me.rank;
  const top = rank <= L.PROMOTE;
  const last = div >= L.DIVISIONS.length - 1;
  const bonus = Math.round((CUP_BONUS[rank - 1] ?? 0) * L.stage(div, tier, plus).prize);
  const onGate = last && rank > 1 && top && gate + 1 >= GATE_AT;
  const champion = last && (rank === 1 || onGate);
  const gateNext = last && top && !champion ? gate + 1 : 0;
  return {
    rank,
    promoted: top && !last,
    champion,
    nextTier: champion && tier < L.TIERS.length - 1,
    bonus,
    last,
    onGate,
    gateNext,
  };
}
