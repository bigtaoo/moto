// The nemesis: bad blood with every rival, and the one who crosses the line first. Split out of
// src/career.ts in 3.3.109.

import * as C from './sim/config';

// Every rival keeps a tally of bad blood with the player: knocking the player off counts double, beating
// them home or being knocked off by them counts one. The bad blood is mutual -- until 3.3.33 the player's
// own knockdowns cancelled it out, so a player who fought well never earned a nemesis at all (the first
// appeared at race 62-76 of an 80-96 race career). That fix overshot: with nothing taking the tally down
// the whole field crossed the line in the first two races, so 3.3.46 made it fade (BEEF_FADE), raised the
// line and put a cooling-off on the rest of the field when one is broken (COOL). The first to reach
// NEMESIS_AT becomes the player's nemesis
// (one at a time): faster and keener in every race (C.NEMESIS), and worth a bounty each time the
// player knocks them off. Beating them outright in a race (knocking them off and finishing ahead) BREAK_AT
// times breaks them for good.

export const NEMESIS_AT = 24;
/** Bad blood fades by this much each race: a rivalry is who you have been tangling with lately. */
export const BEEF_FADE = 0.95;
export const BREAK_AT = 4;
/** Breaking one settles the score with the whole field: everyone else's bad blood is cut to this share. */
export const COOL = 0.5;
/** Cash, times the division's prize multiplier: per revenge KO, for beating them home, for breaking them. */
export const REVENGE_PAY = 60;
export const AHEAD_PAY = 50;
export const BREAK_PAY = 300;

export interface Nemesis {
  id: number;
  /** Times they knocked the player off, since they became the nemesis. */
  hurt: number;
  /** Races the player beat them outright in (knocked them off and finished ahead), towards BREAK_AT. */
  paid: number;
}

export interface Feud {
  /** Bad blood per rider id (0 unused). */
  beef: number[];
  nemesis: Nemesis | null;
  /** Nemeses broken. */
  broken: number;
}

export const newFeud = (): Feud => ({
  beef: Array.from({ length: C.ROSTER.length + 1 }, () => 0),
  nemesis: null,
  broken: 0,
});

/** One race, per rider id: KOs on the player, KOs by the player, finishing place (0: did not finish). */
export interface RaceFeud {
  koPlayer: number[];
  koByPlayer: number[];
  places: number[];
}

export interface FeudOutcome {
  /** The nemesis this race was against, if any. */
  vs: number | null;
  revenge: number;
  ahead: boolean;
  /** Knocked them off and beat them home: one towards breaking them. */
  beaten: boolean;
  broken: boolean;
  cash: number;
  /** A rival who just became the nemesis. */
  fresh: number | null;
}

/** Settle one race's feuds into `f` and say what it paid. */
export function settleFeud(f: Feud, r: RaceFeud, prizeMul: number): FeudOutcome {
  const out: FeudOutcome = { vs: null, revenge: 0, ahead: false, beaten: false, broken: false, cash: 0, fresh: null };
  const me = r.places[0] || 99;
  const n = f.nemesis;
  if (n) {
    out.vs = n.id;
    out.revenge = r.koByPlayer[n.id] ?? 0;
    out.ahead = (r.places[n.id] || 99) > me;
    n.hurt += r.koPlayer[n.id] ?? 0;
    out.beaten = out.revenge > 0 && out.ahead;
    if (out.beaten) n.paid++;
    out.cash += out.revenge * REVENGE_PAY + (out.ahead ? AHEAD_PAY : 0);
    if (n.paid >= BREAK_AT) {
      out.broken = true;
      out.cash += BREAK_PAY;
      f.broken++;
      f.beef[n.id] = 0;
      f.nemesis = null;
      for (let id = 1; id < f.beef.length; id++) f.beef[id] = Math.floor(f.beef[id] * COOL);
    }
  }
  for (let id = 1; id < f.beef.length; id++) {
    if (n && id === n.id) continue;
    f.beef[id] = Math.floor(f.beef[id] * BEEF_FADE);
    const place = r.places[id] ?? 0;
    if (!place && !r.koPlayer[id] && !r.koByPlayer[id]) continue;
    const beat = place > 0 && place < me ? 1 : 0;
    f.beef[id] = f.beef[id] + (r.koPlayer[id] ?? 0) * 2 + beat + (r.koByPlayer[id] ?? 0);
  }
  if (!f.nemesis && !out.broken) {
    let best = 0;
    for (let id = 1; id < f.beef.length; id++) if (f.beef[id] >= NEMESIS_AT && f.beef[id] > f.beef[best]) best = id;
    if (best) {
      f.nemesis = { id: best, hurt: 0, paid: 0 };
      f.beef[best] = 0;
      out.fresh = best;
    }
  }
  out.cash = Math.round(out.cash * prizeMul);
  return out;
}
