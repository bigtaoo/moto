import { describe, expect, it } from 'vitest';
import { parseSave, type Save } from './meta';
import { liveOf, seasonOf } from './live';
import {
  addPts,
  claimAll,
  claimable,
  reached,
  rewardAt,
  seasonEnd,
  seasonLook,
  TIERS,
  TIER_PTS,
  LOOK_SHOW,
} from './season';
import { weekOf } from './weekly';
import { owns, TRACK_PAINTS } from './wardrobe';
import { isOpen, OPEN_AT } from './opens';

// T11 (§3.3.134): the progress track across its period's edges, and the clock set back.

const DAY = 86_400_000;
const MON = Date.UTC(2026, 11, 14); // a Monday
const at = (races: number): Save => {
  const s = parseSave(null);
  s.races = races;
  return s;
};

describe('the progress track', () => {
  it('runs four UTC weeks from a Monday', () => {
    const s = seasonOf(MON);
    const start = seasonEnd(s - 1);
    expect(new Date(start).getUTCDay()).toBe(1);
    expect(seasonOf(start)).toBe(s);
    expect(seasonOf(start - 1)).toBe(s - 1);
    expect(seasonEnd(s) - start).toBe(28 * DAY);
    expect(seasonOf(seasonEnd(s) - 1)).toBe(s);
    expect(seasonOf(seasonEnd(s))).toBe(s + 1);
    expect(weekOf(start) % 4).toBe(0);
  });

  it('has a reward on every tier and the period paint on the last', () => {
    for (let n = 1; n <= TIERS; n++) {
      const r = rewardAt(n, 7, 1);
      if (r.kind === 'cash') expect(r.n).toBeGreaterThan(0);
      if (r.kind === 'show') expect(r.n).toBeGreaterThan(0);
      expect(r.kind === 'look').toBe(n === TIERS);
    }
    expect(rewardAt(TIERS, 7, 1)).toEqual({ kind: 'look', look: seasonLook(7) });
    expect(new Set(TRACK_PAINTS.map((_, i) => seasonLook(i).i)).size).toBe(TRACK_PAINTS.length);
    expect(reached(TIERS * TIER_PTS + 999)).toBe(TIERS);
  });

  it('adds nothing before the track opens, and opens late', () => {
    expect(isOpen(at(OPEN_AT.track - 9), 'track')).toBe(false);
    expect(isOpen(at(OPEN_AT.track - 1), 'track')).toBe(false);
    const s = at(OPEN_AT.track - 1);
    const l = liveOf(s, MON);
    addPts(s, l, 500);
    expect(l.trk.pts).toBe(0);
    const o = at(OPEN_AT.track);
    addPts(o, liveOf(o, MON), 500);
    expect(liveOf(o, MON).trk.pts).toBe(500);
  });

  it('claims each tier once, the paint into the wardrobe', () => {
    const s = at(20);
    const l = liveOf(s, MON);
    l.trk.pts = TIERS * TIER_PTS;
    const cash = s.cash;
    const c = claimAll(s, l, 1);
    expect(c.tiers).toBe(TIERS);
    expect(c.look).toEqual(seasonLook(l.trk.s));
    expect(owns(s, seasonLook(l.trk.s))).toBe(true);
    expect(s.cash - cash).toBe(c.cash);
    expect(claimable(l.trk)).toBe(0);
    expect(claimAll(s, l, 1).tiers).toBe(0);
  });

  it('pays show money for a paint already owned', () => {
    const s = at(20);
    const l = liveOf(s, MON);
    l.trk.pts = TIERS * TIER_PTS;
    l.trk.got = TIERS - 1;
    claimAll(s, l, 1);
    const again = liveOf(s, seasonEnd(l.trk.s + TRACK_PAINTS.length - 1));
    expect(again.trk.s).toBe(l.trk.s + TRACK_PAINTS.length);
    again.trk.pts = TIERS * TIER_PTS;
    again.trk.got = TIERS - 1;
    const c = claimAll(s, again, 1);
    expect(c.look).toBeNull();
    expect(c.show).toBe(LOOK_SHOW);
  });

  it('loses what was not claimed when the period turns', () => {
    const s = at(20);
    const l = liveOf(s, MON);
    l.trk.pts = 700;
    l.trk.got = 2;
    const end = seasonEnd(l.trk.s);
    expect(liveOf(s, end - 1).trk.pts).toBe(700);
    const next = liveOf(s, end);
    expect(next.trk).toMatchObject({ s: l.trk.s + 1, pts: 0, got: 0 });
  });

  it('keeps the track as it was when the clock goes back past the period', () => {
    const s = at(20);
    const l = liveOf(s, MON);
    l.trk.pts = 900;
    l.trk.got = 9;
    const back = liveOf(s, seasonEnd(l.trk.s - 1) - 3 * DAY);
    expect(back.trk).toMatchObject({ s: l.trk.s, pts: 900, got: 9 });
    expect(claimAll(s, back, 1).tiers).toBe(0);
    // and forward again: still the same period, nothing to claim twice
    expect(liveOf(s, MON + DAY).trk).toMatchObject({ pts: 900, got: 9 });
  });

  it('reads a broken field as a fresh track', () => {
    const s = at(20);
    s.live = { trk: { s: 'x', pts: -4, got: 1.5 }, ev: [], vis: 'no' };
    const l = liveOf(s, MON);
    expect(l.trk).toMatchObject({ s: seasonOf(MON), pts: 0, got: 0 });
    expect(l.vis).toBe(0);
    expect(l.ev.w).toBe(weekOf(MON));
  });
});
