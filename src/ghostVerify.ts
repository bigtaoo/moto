// T12 (§3.3.132): is this daily run what it says it is? The collector (server/ghosts.ts) asks before it keeps
// another player's daily ghost for others to chase, and the score it then shows is the one this found.
//
// A daily run takes nothing from the save (src/dailyDay.ts: the day picks the road, the gear and the twist),
// so a ghost's options must be exactly one day's, and that day must be near the server's own. Its inputs are
// played on this build's sim to the tick it was kept at; the world must end the race on that very tick (the
// client keeps a daily ghost on the tick of the 'over' event, src/app/director.ts finishRace), land on the
// recorded hash, and score what the ghost claims. Falls are counted the way the race counts them
// (src/app/race.ts: a 'crash' event for rider 0), so the server's score and the results card's are one number.

import { SIM_VERSION } from './sim/config';
import { hashState } from './sim/hash';
import { Playback } from './sim/replay';
import { dailyOpts, dailyScore } from './dailyDay';
import { readGhost, readOpts } from './ghostCheck';
import { toReplay, type Ghost } from './ghostCode';

/** The sim build the collector checks against; its ghosts are kept in a bucket of their own (server/ghosts.ts). */
export { SIM_VERSION };

export type Verdict =
  | { ok: true; day: number; score: number; ghost: Ghost }
  | { ok: false; why: 'junk' | 'version' | 'road' | 'early' | 'late' | 'hash' | 'score' };

/** Days either side of the server's that a run may be for: a run kept just before midnight UTC lands after it. */
const DAYS: readonly number[] = [0, -1, 1, -2];

const canon = (o: unknown): string => JSON.stringify(readOpts(o));

/** The day whose daily race has these options, near `day`; null when none has. */
export function dayOfOpts(o: unknown, day: number): number | null {
  const want = canon(o);
  for (const d of DAYS) if (canon(dailyOpts(day + d)) === want) return day + d;
  return null;
}

/** Replay a daily ghost (any JSON value: it is checked field by field first) against the day `day`. */
export function verifyDaily(v: unknown, day: number): Verdict {
  const g = readGhost(v);
  if (!g) return { ok: false, why: 'junk' };
  if (g.v !== SIM_VERSION) return { ok: false, why: 'version' };
  const d = dayOfOpts(g.o, day);
  if (d === null) return { ok: false, why: 'road' };
  const p = new Playback(toReplay({ ...g, o: dailyOpts(d) }));
  const w = p.world;
  let falls = 0;
  while (!p.done) {
    if (w.over) return { ok: false, why: 'early' };
    p.step();
    for (const e of w.events) if (e.type === 'crash' && e.rider === 0) falls++;
    w.events.length = 0;
  }
  if (!w.over) return { ok: false, why: 'late' };
  if (hashState(w) !== g.h) return { ok: false, why: 'hash' };
  const score = dailyScore(w, falls).total;
  if (score !== g.s) return { ok: false, why: 'score' };
  return { ok: true, day: d, score, ghost: g };
}
