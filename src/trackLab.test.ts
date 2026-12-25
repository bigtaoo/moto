// G22: the progress track's part for the lab. What the tiers gave before is what they give now; the lab's part comes
// with it, once, through the lab's ledger.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gameNow } from './clock';
import { rideCard } from './lab/box/draw';
import { coreOf } from './lab/core/state';
import { liveOf } from './live';
import { parseSave, type Save } from './meta';
import { claimable, claimAll, rewardAt, TIER_PTS, TIERS } from './season';

const h = vi.hoisted(() => ({ events: [] as [string, Record<string, unknown>][] }));
vi.mock('./funnel', async (real) => ({
  ...(await real<typeof import('./funnel')>()),
  event: (n: string, p: Record<string, unknown>) => h.events.push([n, p]),
}));

const { liveMult } = await import('./liveTake');
const { takeTrack } = await import('./trackTake');
const { labAt, payLab } = await import('./trackLab');

/** A career with `tier` tiers behind it, `got` of them taken. */
const at = (tier: number, got = 0): Save => {
  const s = parseSave(null);
  s.races = 40;
  Object.assign(liveOf(s, gameNow()).trk, { pts: tier * TIER_PTS, got });
  return s;
};
const has = (s: Save) => {
  const { data, cards, boxes } = coreOf(s);
  return { data, cards: { ...cards }, boxes: { ...boxes } };
};

beforeEach(() => {
  h.events.length = 0;
});

describe('what the track gives for the lab', () => {
  it('is on every tier, a crate with every fifth and the safe at the end', () => {
    const all = Array.from({ length: TIERS }, (_, i) => labAt(i + 1));
    expect(all.flatMap((r, i) => (r.kind === 'crate' ? [[i + 1, r.box]] : []))).toEqual([
      [5, 'paper'],
      [10, 'iron'],
      [15, 'paper'],
      [20, 'iron'],
      [25, 'iron'],
      [30, 'safe'],
    ]);
    for (const r of all) if (r.kind !== 'crate') expect(r.n).toBeGreaterThan(0);
  });

  it('comes on top: the cash, the show money and the paint are what they were', () => {
    const with_ = at(TIERS);
    const without = structuredClone(with_);
    takeTrack(with_);
    const got = claimAll(without, liveOf(without, gameNow()), liveMult(without));
    expect(got.tiers).toBe(TIERS);
    const rest = { lab: 0, at: 0, clock: 0 };
    expect({ ...with_, ...rest }).toEqual({ ...without, ...rest });
    expect(rewardAt(TIERS, 7, 1).kind).toBe('look');
  });

  it('is all of it, whether taken at once or a tier at a time', () => {
    const once = at(TIERS);
    takeTrack(once);
    const slow = at(0);
    for (let n = 1; n <= TIERS; n++) {
      liveOf(slow, gameNow()).trk.pts = n * TIER_PTS;
      takeTrack(slow);
    }
    expect(has(slow)).toEqual(has(once));
    expect(has(once)).toMatchObject({ data: 720, cards: { [rideCard(once)]: 36 } });
    expect(has(once).boxes).toMatchObject({ paper: 2, iron: 3, safe: 1 });
  });
});

describe('a claim', () => {
  it('pays the tiers it takes, and those taken before the lab was on them not again', () => {
    const s = at(7, 5);
    takeTrack(s);
    expect(has(s)).toMatchObject({ data: 60, cards: { [rideCard(s)]: 3 } });
    expect(h.events.find(([n]) => n === 'track_claim')?.[1]).toMatchObject({ tiers: 2, data: 60, cards: 3, crates: 0 });
    expect(claimable(liveOf(s, gameNow()).trk)).toBe(0);
  });

  it('pays nothing the second time, nor after a reload', () => {
    const s = at(12);
    takeTrack(s);
    const was = has(s);
    takeTrack(s);
    expect(has(s)).toEqual(was);
    const again = parseSave(JSON.stringify(s));
    takeTrack(again);
    expect(has(again)).toEqual(was);
  });

  it('is in the lab’s ledger under its own name', async () => {
    payLab(at(5), 0, 5);
    await Promise.resolve();
    const paid = h.events.filter(([, p]) => p.src === 'lobby.track');
    expect(paid).toEqual([['wallet', { src: 'lobby.track', data: 120, cards: 6, boxes: 1 }]]);
  });

  it('has nothing past the last tier', () => {
    const s = at(0);
    expect(payLab(s, TIERS, TIERS + 9)).toEqual({ data: 0, cards: 0, crates: 0 });
    expect(payLab(s, 3, 3)).toEqual({ data: 0, cards: 0, crates: 0 });
    expect(coreOf(s).data).toBe(0);
  });
});
