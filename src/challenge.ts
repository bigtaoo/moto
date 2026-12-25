// S15 (§3.3.112): racing your own ghost, and daring a friend. What a finished free race or daily run did
// against the ghost it was kept beside (`news`), and the challenge codes the results card hands out.
//
// A code is the race and the result: F (a free race: its seed, stage and the tick the line was crossed
// on) or D (the daily: the day, its stage, and the score). Playgama has no share sheet (bridge.social is
// not supported there), so the card copies a line of text with the code in it; the friend types the code
// on the free race page, or arrives with it as the game's `payload` (bridge.platform.payload, from the
// page's ?payload=). §3.3.177: the game has a page of its own in Playgama's catalog now, so there the line
// ends in a link to it with the code as its payload, and a player who comes in by one gets a card that
// starts the dared race (src/app/dareOffer.ts).

import { DIVISIONS, TIERS } from './sim/ladder';
import { NEW_ROADS, OLD_ROADS } from './sim/roads';
import { TICK_HZ } from './sim/config';
import { live } from './platform';

export interface Dare {
  daily: boolean;
  /** A free race's seed, or the daily's day. */
  seed: number;
  /** The track: a division, or past those a licence class's road (src/ghostStore.ts trackOf). */
  div: number;
  tier: number;
  /** The tick the line was crossed on (free), or the score (daily). */
  val: number;
}

const b36 = (n: number): string => n.toString(36).toUpperCase();

export const dareCode = (d: Dare): string =>
  `${d.daily ? 'D' : 'F'}${b36(d.seed)}-${b36(d.div)}${b36(d.tier)}-${b36(d.val)}`;

/** The game's page in Playgama's catalog: its ?payload= reaches the game as the Bridge's payload. */
const PAGE = 'https://playgama.com/game/dummy-brawl';

/** What the copied line ends in: on Playgama a link that brings the friend in with the code, elsewhere nothing. */
export const dareLink = (code: string): string =>
  live()?.platform.id === 'playgama' ? ` ${PAGE}?payload=${code}` : '';

/** The stage a free dare is ridden on, as a free race takes it: past the divisions the track is a licence class's
 *  road by its id, which a free race rides from the first division's slot (src/free.ts `scenes`). */
export const dareStage = (d: Dare): { div: number; tier: number; road?: number } =>
  d.div < OLD_ROADS ? { div: d.div, tier: d.tier } : { div: 0, tier: d.tier, road: d.div };

/** The first challenge code in `text` (a pasted line, a typed code, the payload), or null. */
export function readDare(text: unknown): Dare | null {
  const m = /\b([FD])([0-9A-Z]{1,8})-([0-9A-Z])([0-9A-Z])-([0-9A-Z]{1,8})\b/i.exec(String(text ?? ''));
  if (!m) return null;
  const n = (s: string) => parseInt(s, 36);
  const d: Dare = { daily: m[1].toUpperCase() === 'D', seed: n(m[2]), div: n(m[3]), tier: n(m[4]), val: n(m[5]) };
  return d.div < DIVISIONS.length + NEW_ROADS.length && d.tier < TIERS.length && d.seed > 0 && d.val > 0 ? d : null;
}

/** A free race's result as the code and the card show it: seconds to the tenth. */
export const secs = (ticks: number): string => (ticks / TICK_HZ).toFixed(1);

/** What the last free race or daily run did against its ghost, and against a friend's dare. */
export interface News {
  daily: boolean;
  /** This run: the finish tick (free; 0 = never got there) or the score (daily). */
  s: number;
  /** The ghost's, before this run; null when there was none for this race. */
  was: number | null;
  /** A ghost rode alongside. */
  raced: boolean;
  /** T12: the daily rode against one of the day's best runs from other players, which scored this. */
  top?: number | null;
  /** The dare taken on: its result, and whether this run beat it. */
  dare: { val: number; beat: boolean } | null;
  /** The code for this run, to dare a friend with (null: nothing to dare, a free race not finished). */
  code: string | null;
}

export const ghostNews: { last: News | null; dare: Dare | null } = { last: null, dare: null };

/** A dare handed in with the game itself (the Bridge's payload), if it holds one. */
export function payloadDare(): Dare | null {
  try {
    return readDare(live()?.platform?.payload);
  } catch {
    return null;
  }
}
