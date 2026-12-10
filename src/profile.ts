// The player's own record for the profile page (S11): what the save did not count already. Races, wins
// and knockouts are in `races` and `life`; the nemeses in `feud`. This adds the longest KO chain, the best
// place in each division, the races on each ride, and how each rival has fared against the player.
// Counted when a cup race pays out (src/profileCount.ts, its own chunk, from src/raceEnd.ts); the page
// itself is view/profilePage.ts.

import { ROSTER } from './sim/config';
import { DIVISIONS, VEHICLES } from './sim/ladder';

export interface Prof {
  /** The longest KO chain in one race. */
  chain: number;
  /** Best finishing place per division index (0: never finished a race there). */
  place: number[];
  /** Races finished per ride (VEHICLES index). */
  rode: number[];
  /** Per rider id (0 unused): races the player finished ahead of them, and behind them. */
  ahead: number[];
  behind: number[];
}

const zeros = (n: number) => Array.from({ length: n }, () => 0);

export const newProf = (): Prof => ({
  chain: 0,
  place: zeros(DIVISIONS.length),
  rode: zeros(VEHICLES.length),
  ahead: zeros(ROSTER.length + 1),
  behind: zeros(ROSTER.length + 1),
});

const count = (v: unknown) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** The record from a save's JSON: a missing or junk entry is 0, an array of the wrong length is cut or padded. */
export function readProf(p: unknown): Prof {
  const out = newProf();
  const o = p && typeof p === 'object' ? (p as Record<string, unknown>) : {};
  out.chain = count(o.chain);
  for (const k of ['place', 'rode', 'ahead', 'behind'] as const) {
    const a = o[k];
    if (Array.isArray(a)) for (let i = 0; i < out[k].length; i++) out[k][i] = count(a[i]);
  }
  return out;
}

/** The ride with the most races on it (the lower index on a tie), or -1 before the first race. */
export function favRide(p: Prof): number {
  let best = -1;
  p.rode.forEach((n, i) => {
    if (n > 0 && (best < 0 || n > p.rode[best])) best = i;
  });
  return best;
}
