// T11 (§3.3.134): the save's `live` field -- the progress track, this week's event and the welcome back --
// checked where it is read, as src/col.ts checks `col`. Every date here is the game's (src/clock.ts
// `gameNow`), and nothing ever rolls backwards: a clock set back further than the clock's own seven days of
// healing finds the track and the event as it left them, not an earlier period it could claim again.
//
// Read only by lazy chunks (the race tally, the T11 pages), so none of it is on the first screen.

import { weekOf } from './weekly';

/** The 4-week progress track: its period, the points this period, the tiers claimed, and the last counts of
 *  the day's and the week's finished tasks it has paid points for. */
export interface Track {
  /** The period (src/season.ts `seasonOf`). */
  s: number;
  pts: number;
  /** Tiers claimed: tiers are claimed in order, so this is the highest one. */
  got: number;
  /** The daily challenges' day and how many of them were done when last counted. */
  dk: number;
  dn: number;
  /** The weekly tasks' week and how many were done when last counted. */
  wk: number;
  wn: number;
}

/** This week's event (src/events.ts): its week, your best and runs, your best five, the score goals reached. */
export interface EvState {
  w: number;
  best: number;
  runs: number;
  top: number[];
  /** Score goals reached (and paid), in order. */
  got: number;
}

/** A welcome back given: the day, the races towards its goal, and whether the goal has paid. */
export interface Back {
  day: number;
  n: number;
  paid: boolean;
}

export interface Live {
  trk: Track;
  ev: EvState;
  /** The last day the title was seen (never lowered), and the day of the last welcome back. */
  vis: number;
  wbAt: number;
  /** The welcome back's goal, while it runs. */
  wb: Back | null;
  /** Every event's best added up: the `event_points` board's score, once that board exists. */
  ept: number;
}

const whole = (v: unknown): number => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : 0);
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** The period of the progress track `now` is in: four UTC weeks, from a Monday. */
export const seasonOf = (now: number): number => Math.floor(weekOf(now) / 4);

export const newTrack = (s: number): Track => ({ s, pts: 0, got: 0, dk: 0, dn: 0, wk: 0, wn: 0 });
export const newEv = (w: number): EvState => ({ w, best: 0, runs: 0, top: [], got: 0 });

function readTrack(v: unknown, s: number): Track {
  const o = obj(v);
  const was = whole(o.s);
  // a later period starts afresh: what was not claimed is gone (the card's rule). An earlier one (a clock set
  // far back) keeps the track as it was.
  if (was < s) return newTrack(s);
  return {
    s: was,
    pts: whole(o.pts),
    got: whole(o.got),
    dk: whole(o.dk),
    dn: whole(o.dn),
    wk: whole(o.wk),
    wn: whole(o.wn),
  };
}

function readEv(v: unknown, w: number): EvState {
  const o = obj(v);
  const was = whole(o.w);
  if (was < w) return newEv(w);
  const top = Array.isArray(o.top)
    ? o.top
        .map(whole)
        .filter((n) => n > 0)
        .slice(0, 5)
    : [];
  return { w: was, best: whole(o.best), runs: whole(o.runs), top, got: whole(o.got) };
}

function readBack(v: unknown): Back | null {
  if (!v || typeof v !== 'object') return null;
  const o = obj(v);
  return { day: whole(o.day), n: whole(o.n), paid: o.paid === true };
}

/** The save's live state, checked and rolled on to `now`'s period and week; written back to the save. */
export function liveOf(save: { live: Record<string, unknown> }, now: number): Live {
  const o = save.live;
  const l: Live = {
    trk: readTrack(o.trk, seasonOf(now)),
    ev: readEv(o.ev, weekOf(now)),
    vis: whole(o.vis),
    wbAt: whole(o.wbAt),
    wb: readBack(o.wb),
    ept: whole(o.ept),
  };
  save.live = l as unknown as Record<string, unknown>;
  return l;
}
