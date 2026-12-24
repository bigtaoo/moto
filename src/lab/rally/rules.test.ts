// G12: a run from setting off to its end: what each stage pays, what a slip costs, what is left after a page is closed
// in the middle of it, and that nothing of it stays behind.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countAd } from '../../adCap';
import { parseSave, type Save } from '../../meta';
import { PRIZE } from '../../sim/config';
import { stage } from '../../sim/ladder';
import { weekOf } from '../../weekly';
import { lab } from '../core/run';
import { coreOf } from '../core/state';
import { MODS } from './mods';
import { stageOpts } from './ride';
import { routeOf } from './route';
import * as STAKES from '../../free';
import * as R from './rules';
import { rallyOf } from './run';
import { askedFor, BACK, backFor, cellOf, LEVELS, STAKE_TOP } from './table';

const events: [string, Record<string, unknown>][] = [];
vi.mock('../../funnel', async (real) => ({
  ...(await real<typeof import('../../funnel')>()),
  event: (n: string, p: Record<string, unknown>) => events.push([n, p]),
}));

const NOW = Date.UTC(2026, 11, 24, 12);
const id = (name: string): number => MODS.findIndex((m) => m.id === name);
const make = (clear = 0, cash = 10_000): Save =>
  parseSave(JSON.stringify({ v: 7, races: 40, cash, lab: { rally: { clear } } }));
const again = (s: Save): Save => parseSave(JSON.stringify(s));
const runOf = (s: Save) => {
  const { run } = rallyOf(s);
  if (!run) throw new Error('no run');
  return run;
};
/** One stage: the pick that is due, the ride, the flag. */
function ride(s: Save, place = 1, falls = 0): R.Done {
  const offer = R.offerOf(s, []);
  if (offer) R.pick(s, offer.find((i) => !MODS[i].deed && !MODS[i].curse && !MODS[i].purse) ?? offer[0]);
  expect(R.setOff(s)).toBe(true);
  const d = R.finish(s, { place, falls, pts: 1000 });
  if (!d) throw new Error('no stage');
  return d;
}

beforeEach(() => {
  events.length = 0;
});

describe('a run', () => {
  it('starts at the next level at most, one at a time', () => {
    const s = make(3);
    for (const lv of [0, 5, LEVELS + 1]) expect(R.start(s, lv, 0, NOW)).toBe(false);
    expect(R.start(s, 4, 0, NOW)).toBe(true);
    expect(runOf(s)).toMatchObject({ lv: 4, w: weekOf(NOW), at: 0, slips: 2, wear: 0, picks: [] });
    expect(R.start(s, 1, 0, NOW)).toBe(false);
    expect(R.start(make(LEVELS), LEVELS, 0, NOW)).toBe(true);
  });

  it('gives gear after the fourth and the eighth stage, and a crate at the end; a safe the first time only', () => {
    const s = make();
    const have = (k: 'iron' | 'safe'): number => coreOf(s).boxes[k] ?? 0;
    for (const safe of [1, 1]) {
      R.start(s, 1, 0, NOW);
      const gear = Array.from({ length: 8 }, () => ride(s).gear.length);
      expect(gear).toEqual([0, 0, 0, 1, 0, 0, 0, 1]);
      const iron = have('iron');
      const o = R.end(s);
      expect(o).toMatchObject({ won: true, stages: 8, iron: 1 });
      expect([have('iron') - iron, have('safe')]).toEqual([1, safe]);
    }
    expect(coreOf(s).gear).toHaveLength(4);
    expect(rallyOf(s)).toMatchObject({ clear: 1, run: null });
  });

  it('pays a stage 0.36 of its place’s prize in the level’s season', () => {
    const s = make();
    R.start(s, 1, 0, NOW);
    const { div } = routeOf(weekOf(NOW), 1)[0];
    const cash = s.cash;
    const d = ride(s, 2);
    expect(d.cash).toBe(Math.round(PRIZE[1] * stage(div, cellOf(1).tier).prize * 0.36));
    expect(s.cash - cash).toBe(d.cash);
    expect(runOf(s).cash).toBe(d.cash);
    expect(R.stagePay(runOf(s), div, 8)).toBeLessThan(d.cash);
    expect(R.stagePay(runOf(s), div, 99)).toBe(0);
    // more in a better class
    expect(R.stagePay({ ...runOf(s), lv: 9 }, div, 1)).toBeGreaterThan(R.stagePay(runOf(s), div, 1));
  });

  it('takes a slip for a place under the top three and ends without any', () => {
    const s = make();
    R.start(s, 1, 0, NOW);
    expect([ride(s, 3).ok, ride(s, 4).ok]).toEqual([true, false]);
    expect(runOf(s).slips).toBe(1);
    ride(s, 8);
    expect(runOf(s).slips).toBe(0);
    expect(R.setOff(s)).toBe(false);
    expect(R.offerOf(s, [])).toBeNull();
    expect(R.finish(s, { place: 1, falls: 0, pts: 1 })).toBeNull();
    const o = R.end(s);
    expect(o).toMatchObject({ won: false, first: false, stages: 3, iron: 0, safe: 0 });
    expect(rallyOf(s).clear).toBe(0);
    expect([coreOf(s).boxes.iron ?? 0, coreOf(s).boxes.safe ?? 0]).toEqual([0, 0]);
  });

  it('gives no gear for a stage that was not made, ridden to the end or not (§3.3.205)', () => {
    const s = make();
    R.start(s, 1, 0, NOW);
    for (let i = 0; i < 3; i++) ride(s);
    expect(ride(s, 4)).toMatchObject({ ok: false, gear: [] });
    for (let i = 0; i < 3; i++) ride(s);
    expect(ride(s, 8)).toMatchObject({ ok: false, gear: [] });
    expect(coreOf(s).gear ?? []).toHaveLength(0);
  });

  it('is won with the ad’s slip after the last stage took the last: one more stage lost, wherever it was', () => {
    for (const lost of [
      [0, 7],
      [0, 1],
    ]) {
      const s = make();
      R.start(s, 1, 0, NOW);
      for (let i = 0; i < 8; i++) {
        ride(s, lost.includes(i) ? 5 : 1);
        if (!runOf(s).slips) expect(R.revive(s)).toBe(true);
      }
      expect(runOf(s)).toMatchObject({ at: 8, slips: 1 });
      expect(R.end(s)).toMatchObject({ won: true, first: true });
    }
  });

  it('is not won with the last slip lost on the last stage', () => {
    const s = make();
    R.start(s, 1, 0, NOW);
    ride(s, 5);
    for (let i = 0; i < 6; i++) ride(s);
    ride(s, 5);
    expect(runOf(s)).toMatchObject({ at: 8, slips: 0 });
    expect(R.end(s)?.won).toBe(false);
  });

  it('carries its damage from stage to stage, up to a wreck, and never the career’s', () => {
    const s = make();
    const wear = s.wear;
    R.start(s, 1, 0, NOW);
    ride(s, 1, 2);
    expect(runOf(s).wear).toBe(0.12);
    ride(s, 1, 3);
    expect(runOf(s).wear).toBe(0.3);
    ride(s, 1, 90);
    expect(runOf(s).wear).toBe(1);
    expect(s.wear).toBe(wear);
    R.end(s);
    R.start(s, 1, 0, NOW);
    expect(runOf(s).wear).toBe(0);
  });

  it('leaves nothing in the lab’s numbers', () => {
    const s = make();
    const bare = JSON.stringify(stageOpts(s, { ...freshRun(s) }, []));
    R.start(s, 1, 0, NOW);
    for (let i = 0; i < 4; i++) ride(s);
    R.end(s);
    expect(R.rules.add).toBeUndefined();
    expect(JSON.stringify(stageOpts(s, { ...freshRun(s) }, []))).toBe(bare);
  });

  it('has its events', () => {
    const s = make();
    R.start(s, 1, 0, NOW);
    ride(s);
    ride(s);
    R.end(s);
    expect(events.map(([n]) => n)).toEqual(['rally_start', 'rally_mod', 'rally_end']);
    expect(events[2][1]).toMatchObject({ lv: 1, won: 0, n: 2, slips: 2, left: 0, ad: 0 });
    expect(String(events[1][1].not).split(',')).toHaveLength(2);
  });
});

function freshRun(s: Save) {
  const t = again(s);
  rallyOf(t).run = null;
  R.start(t, 1, 0, NOW, () => 0.5);
  return runOf(t);
}

describe('a pick', () => {
  const at1 = (offer: string[], more: object = {}): Save => {
    const s = make();
    R.start(s, 1, 0, NOW);
    ride(s);
    Object.assign(runOf(s), { offer: offer.map(id), ...more });
    return s;
  };

  it('has to be one of the three, once', () => {
    const s = at1(['fists', 'arm_pan', 'glass']);
    expect(R.setOff(s)).toBe(false);
    expect([R.pick(s, id('pads')), R.pick(s, 99)]).toEqual([false, false]);
    expect(R.pick(s, id('fists'))).toBe(true);
    expect(R.pick(s, id('glass'))).toBe(false);
    expect(R.offerOf(s, [])).toBeNull();
  });

  it('mends, gives a slip or a crate at once', () => {
    const tape = at1(['tape', 'arm_pan', 'fists'], { wear: 0.5 });
    R.pick(tape, id('tape'));
    expect(runOf(tape).wear).toBe(0.25);
    const slip = at1(['slip', 'arm_pan', 'fists'], { slips: 1 });
    R.pick(slip, id('slip'));
    expect(runOf(slip).slips).toBe(2);
    const crate = at1(['crate', 'arm_pan', 'fists']);
    const had = coreOf(crate).boxes.paper ?? 0;
    R.pick(crate, id('crate'));
    expect(coreOf(crate).boxes.paper).toBe(had + 1);
  });

  it('doubles the stage it curses, gear and all, and that one only', () => {
    const s = make();
    R.start(s, 1, 0, NOW);
    for (let i = 0; i < 3; i++) ride(s);
    runOf(s).offer = ['curse_bats', 'arm_pan', 'fists'].map(id);
    R.pick(s, id('curse_bats'));
    const { div } = routeOf(weekOf(NOW), 1)[3];
    const plain = R.stagePay({ ...runOf(s), picks: [] }, div, 1);
    R.setOff(s);
    const d = R.finish(s, { place: 1, falls: 0, pts: 1 });
    expect([d?.cursed, d?.cash, d?.gear.length]).toEqual([true, plain * 2, 2]);
    expect(ride(s).cursed).toBe(false);
  });

  it('raises the pay of the stages after a side bet', () => {
    const s = at1(['sidebet', 'arm_pan', 'fists']);
    const before = R.stagePay(runOf(s), 0, 1);
    R.pick(s, id('sidebet'));
    expect(R.stagePay(runOf(s), 0, 1) / before).toBeCloseTo(1.5, 1);
  });
});

describe('a page closed', () => {
  it('comes back to the same run and the same offer at every step', () => {
    let s = make();
    R.start(s, 1, 0, NOW);
    for (let i = 0; i < 7; i++) {
      s = again(s);
      ride(s, 1, 1);
      const offer = [...(R.offerOf(s, []) ?? [])];
      const run = structuredClone(runOf(s));
      s = again(s);
      expect(runOf(s)).toEqual(run);
      expect(R.offerOf(s, [])).toEqual(offer);
    }
    expect(runOf(s).at).toBe(7);
  });

  it('in the middle of a stage rides it again: free the first time, a slip from then on', () => {
    let s = make();
    R.start(s, 1, 0, NOW);
    ride(s);
    R.pick(s, R.offerOf(s, [])?.[0] ?? -1);
    const cost: boolean[] = [];
    for (let i = 0; i < 3; i++) {
      R.setOff(s);
      s = again(s);
      expect(runOf(s).on).toBe(true);
      cost.push(R.comeBack(s));
      expect(runOf(s)).toMatchObject({ at: 1, on: false });
    }
    expect(cost).toEqual([false, true, true]);
    expect(runOf(s).slips).toBe(0);
    expect(R.comeBack(s)).toBe(false);
  });

  it('keeps its week’s route when the week turns, and counts for the week it set out in (§3.3.205)', () => {
    const s = make();
    R.start(s, 1, 0, NOW);
    const next = NOW + 7 * 86_400_000;
    const div = routeOf(weekOf(NOW), 1)[0].div;
    expect(ride(s).div).toBe(div);
    expect(R.end(s)?.rank).toBe(1);
    expect(R.bestOf(s, next)).toEqual([]);
    expect(R.bestOf(s, NOW)).toHaveLength(1);
    // the new week has its own by now: a run that late is among nobody's
    R.start(s, 1, 0, NOW);
    ride(s);
    const late = structuredClone(runOf(s));
    R.end(s);
    R.start(s, 1, 0, next);
    ride(s);
    R.end(s);
    rallyOf(s).run = late;
    expect(R.end(s)?.rank).toBe(0);
    expect(R.bestOf(s, next)).toHaveLength(1);
  });
});

describe('the ad', () => {
  it('brings one slip back, once a run and three times a day', () => {
    const s = make();
    for (let i = 0; i < 4; i++) {
      R.start(s, 1, 0, NOW);
      expect(R.canSave(s)).toBe(false);
      ride(s, 5);
      ride(s, 5);
      expect(R.canSave(s)).toBe(i < 3);
      expect(R.revive(s)).toBe(i < 3);
      if (i < 3) {
        countAd(s, 'rally_card');
        expect(runOf(s)).toMatchObject({ slips: 1, ad: true });
        ride(s, 5);
        expect(R.revive(s)).toBe(false);
      }
      R.end(s);
    }
    expect(R.canSave(s)).toBe(false);
    expect(R.revive(s)).toBe(false);
  });
});

describe('a stake', () => {
  it('goes when the run sets off and comes back 1.8 times when it is won', () => {
    const s = make();

    const bet = STAKES.stakes(s.cash)[0];
    const cash = s.cash;
    expect(R.start(s, 1, bet, NOW)).toBe(true);
    expect(s.cash).toBe(cash - bet);
    for (let i = 0; i < 8; i++) ride(s);
    const before = s.cash;
    expect(R.end(s)?.back).toBe(Math.round(bet * 1.8));
    expect(s.cash).toBe(before + Math.round(bet * 1.8));
  });

  it('is gone with a run that is given up, and is not taken on a level already cleared', () => {
    const s = make(1);
    const bet = STAKES.stakes(s.cash)[0];
    expect(R.start(s, 1, bet, NOW)).toBe(false);
    expect(R.start(s, 2, bet + 1, NOW)).toBe(false);
    expect(R.start(s, 2, bet, NOW)).toBe(true);
    const cash = s.cash;
    expect(R.end(s)).toMatchObject({ back: 0, stages: 0 });
    expect(s.cash).toBe(cash);
    expect(R.end(s)).toBeNull();
  });
});

describe('a stake on a level long outgrown (§3.3.205)', () => {
  /** The player's power, as the departments give it. */
  const strong = (power: number) =>
    vi.spyOn(lab, 'adds').mockReturnValue([{ id: 'research', add: { attack: power - 1000, defence: power - 1000 } }]);
  afterEach(() => vi.restoreAllMocks());
  const asks = askedFor(1);
  const bet = STAKES.stakes(10_000)[2];
  const won = (at: number, then: (stage: number) => void = () => {}): number => {
    strong(at);
    const s = make();
    expect(R.start(s, 1, bet, NOW)).toBe(true);
    for (let i = 0; i < 8; i++) {
      then(i);
      ride(s);
    }
    return R.end(s)?.back ?? -1;
  };

  it('comes back 1.8 times to who is just up to it, less the stronger, and as it was from 1.3 times', () => {
    expect([won(1000), won(asks), won(asks * 1.3), won(asks * 6)]).toEqual([bet * 1.8, bet * 1.8, bet, bet]);
    let last = BACK;
    for (let x = 0.5; x < 3; x += 0.05) {
      const back = backFor(askedFor(9) * x, 9);
      expect(back).toBeLessThanOrEqual(last);
      expect(back).toBeGreaterThanOrEqual(1);
      last = back;
    }
  });

  /**
   * Stages in the top three out of a hundred, by power next to the level's: levels 2, 7, 12, 18, 23 and 29 ridden by
   * the bot (scripts/grow/rallyClear.ts, sixty runs each), the best level of the six at each.
   */
  const TOP3 = { 1.3: 0.97, 1.5: 0.97, 1.75: 0.97, 2.2: 0.98 };
  it('is no way to make money for who has outgrown the level, even with the ad’s slip', () => {
    for (const [x, p] of Object.entries(TOP3)) {
      // no more than two of the eight lost: the two slips, one of them bought back
      const cleared = [0, 1, 2].reduce((a, k) => a + [1, 8, 28][k] * p ** (8 - k) * (1 - p) ** k, 0);
      for (let lv = 1; lv <= LEVELS; lv++) {
        const gain = Math.min(1, cleared) * backFor(askedFor(lv) * Number(x), lv) - 1;
        expect(gain, `level ${lv} at ${x}`).toBeLessThanOrEqual(0);
      }
    }
    // and a sure thing is worth nothing
    expect(backFor(askedFor(4) * 100, 4)).toBe(1);
  });

  it('pays by the strongest the player was on the way: gear left at home for the start is no trick', () => {
    expect(won(asks, (i) => i === 3 && strong(asks * 3))).toBe(bet);
    expect(won(asks * 3, (i) => i === 3 && strong(asks))).toBe(bet);
  });

  it('is read back within reason', () => {
    for (const [back, is] of [
      [99, undefined],
      [0.5, undefined],
      ['x', undefined],
      [1.4, 1.4],
    ]) {
      const s = make();
      strong(asks);
      R.start(s, 1, bet, NOW);
      Object.assign(runOf(s), { stake: 9e8, back });
      expect(runOf(again(s))).toMatchObject({ stake: STAKE_TOP });
      expect(runOf(again(s)).back).toBe(is);
    }
  });
});

describe('the week’s best', () => {
  it('are five, the best first, and gone the week after', () => {
    const s = make();
    for (let n = 1; n <= 7; n++) {
      R.start(s, 1, 0, NOW);
      R.setOff(s);
      R.finish(s, { place: 1, falls: 0, pts: n * 100 });
      expect(R.end(s)?.rank).toBe(1);
    }
    expect(R.bestOf(s, NOW).map((b) => b.pts)).toEqual([700, 600, 500, 400, 300]);
    expect(R.bestOf(s, NOW + 7 * 86_400_000)).toEqual([]);
    R.start(s, 1, 0, NOW);
    expect(R.end(s)?.rank).toBe(0); // no stage, no score
  });

  it('are not kept from the player by a week still to come: a clock put back, or a broken save', () => {
    const s = make();
    rallyOf(s).best = { w: weekOf(NOW) + 500, top: [{ pts: 9e6, lv: 1, n: 8 }] };
    R.start(s, 1, 0, NOW);
    ride(s);
    expect(R.end(s)?.rank).toBe(1);
    expect(R.bestOf(s, NOW)).toHaveLength(1);
  });

  it('score more at a higher level', () => {
    const s = make(10);
    R.start(s, 11, 0, NOW);
    R.setOff(s);
    R.finish(s, { place: 1, falls: 0, pts: 1000 });
    expect(R.end(s)?.pts).toBe(2000);
  });
});

describe('the department', () => {
  it('starts with no level, and has a dot while an offer waits to be picked from (§3.3.213)', () => {
    const s = parseSave(null);
    expect(R.rules.dot?.(s as never, NOW)).toBe(0);
    R.rules.first?.(s as never, NOW);
    expect(rallyOf(s)).toMatchObject({ clear: 0, run: null });
    R.start(s, 1, 0, NOW);
    expect(R.rules.dot?.(s as never, NOW)).toBe(0);
    R.setOff(s);
    R.finish(s, { place: 1, falls: 0, pts: 1000 });
    expect(R.rules.dot?.(s as never, NOW)).toBe(1);
  });
});
