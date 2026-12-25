import { describe, it, expect } from 'vitest';
import {
  newCup,
  cupRaces,
  cupGoal,
  FIRST_CUP,
  scoreRace,
  standings,
  cupOver,
  endCup,
  GATE_AT,
  CUP_RACES,
  POINTS,
  FINALE_PTS,
  isFinale,
  CUP_BONUS,
} from './cup';
import { newFeud, settleFeud, REVENGE_PAY, AHEAD_PAY, BREAK_PAY, BREAK_AT, COOL } from './feud';
import { rebornPay, settleRace, type RaceSummary } from './career';
import { buyUpgrade, upgradePrice, upgradeLock, rideState, chooseRide } from './garageRules';
import { parseSave } from './meta';
import * as C from './sim/config';
import * as L from './sim/ladder';

/** One race as the career settles it: the player in `place`, nothing else going on. */
const raceSummary = (place: number, extra: Partial<RaceSummary> = {}): RaceSummary => ({
  place,
  kos: 0,
  grudgeKos: 0,
  shoves: 0,
  nearPay: 0,
  chainPay: 0,
  fines: 0,
  grudges: [],
  places: places(place),
  koPlayer: Array(C.ROSTER.length + 1).fill(0),
  koByPlayer: Array(C.ROSTER.length + 1).fill(0),
  ...extra,
});

/** Places for the player and the roster: the player at `me`, the rivals filling the rest in id order. */
function places(me: number): number[] {
  const out = [me];
  let p = 1;
  for (let id = 1; id <= C.ROSTER.length; id++) {
    if (p === me) p++;
    out.push(p++);
  }
  return out;
}

describe('career cup', () => {
  it('adds points by place and counts the races', () => {
    const cup = newCup();
    scoreRace(cup, places(2));
    expect(cup.pts[0]).toBe(POINTS[1]);
    expect(cup.pts[1]).toBe(POINTS[0]);
    expect(cup.race).toBe(1);
    expect(cupOver(cup)).toBe(false);
  });

  it('scores the last race of a cup double, and only that one', () => {
    const cup = newCup();
    for (let i = 0; i < CUP_RACES - 1; i++) {
      expect(isFinale(cup)).toBe(false);
      scoreRace(cup, places(2));
    }
    const before = cup.pts[0];
    expect(before).toBe(POINTS[1] * (CUP_RACES - 1));
    expect(isFinale(cup)).toBe(true);
    scoreRace(cup, places(2));
    expect(cup.pts[0] - before).toBe(POINTS[1] * FINALE_PTS);
    expect(cupOver(cup)).toBe(true);
  });

  it('lets the finale still swing a cup the player was out of', () => {
    // 4th going into the last race, then wins it: double points carry them over the line
    const cup = newCup();
    for (let i = 0; i < CUP_RACES - 1; i++) scoreRace(cup, places(4));
    expect(standings(cup).find((r) => r.id === 0)!.rank).toBeGreaterThan(L.PROMOTE);
    scoreRace(cup, places(1));
    expect(endCup(cup, 1).promoted).toBe(true);
  });

  it('promotes a top-3 finisher with a bonus, and holds back the rest', () => {
    const good = newCup();
    for (let i = 0; i < CUP_RACES; i++) scoreRace(good, places(2));
    expect(cupOver(good)).toBe(true);
    const e = endCup(good, 1);
    expect(e.rank).toBeLessThanOrEqual(3);
    expect(e.promoted).toBe(true);
    expect(e.bonus).toBe(Math.round(CUP_BONUS[e.rank - 1] * L.DIVISIONS[1].prize));

    const bad = newCup();
    for (let i = 0; i < CUP_RACES; i++) scoreRace(bad, places(6));
    const b = endCup(bad, 1);
    expect(b.promoted).toBe(false);
    expect(b.bonus).toBe(0);
  });

  it('crowns the champion in the top division instead of promoting', () => {
    const cup = newCup();
    for (let i = 0; i < CUP_RACES; i++) scoreRace(cup, places(1));
    const e = endCup(cup, L.DIVISIONS.length - 1);
    expect(e).toMatchObject({ rank: 1, promoted: false, champion: true });
    expect(standings(cup)[0].id).toBe(0);
  });

  it('lets the second top-three cup in a row through the top division', () => {
    const last = L.DIVISIONS.length - 1;
    const near = () => {
      const c = newCup();
      for (let i = 0; i < CUP_RACES; i++) scoreRace(c, places(2));
      return c;
    };

    // first near miss: no title, but it is remembered
    const a = endCup(near(), last, 0, 0, 0);
    expect(a).toMatchObject({ champion: false, promoted: false, last: true, onGate: false, gateNext: 1 });
    expect(a.rank).toBeGreaterThan(1);

    // second in a row: through, and the counter starts over
    const b = endCup(near(), last, 0, 0, a.gateNext);
    expect(b).toMatchObject({ champion: true, onGate: true, gateNext: 0 });
    expect(GATE_AT).toBe(2);
  });

  it('forgets the near miss when the player drops out of the top three', () => {
    const last = L.DIVISIONS.length - 1;
    const off = newCup();
    for (let i = 0; i < CUP_RACES; i++) scoreRace(off, places(6));
    const e = endCup(off, last, 0, 0, 1);
    expect(e).toMatchObject({ champion: false, onGate: false, gateNext: 0 });
  });

  it('carries the near miss through the save, and a won cup clears it', () => {
    const save = parseSave(null);
    save.div = L.DIVISIONS.length - 1;
    save.cup = newCup(); // past the short first cup
    expect(save.gate).toBe(0);
    for (let i = 0; i < CUP_RACES; i++) settleRace(save, raceSummary(2));
    expect(save.gate).toBe(1);
    expect(save.tier).toBe(0);
    for (let i = 0; i < CUP_RACES; i++) settleRace(save, raceSummary(2));
    expect(save.gate).toBe(0);
    expect(save.tier).toBe(1); // through to the next season on the second top-three cup
  });
});

describe('the first cup', () => {
  it('is FIRST_CUP races long, with the finale double, and every cup after it is CUP_RACES', () => {
    const save = parseSave(null);
    expect(cupRaces(save.cup)).toBe(FIRST_CUP);
    for (let i = 0; i < FIRST_CUP - 1; i++) expect(settleRace(save, raceSummary(2)).end).toBeNull();
    expect(isFinale(save.cup)).toBe(true);
    const last = settleRace(save, raceSummary(2));
    expect(last.end?.promoted).toBe(true);
    expect(last.cupOf).toBe(FIRST_CUP);
    expect(cupRaces(save.cup)).toBe(CUP_RACES);
  });

  it('keeps a short cup short through a reload, and an old save cup at CUP_RACES', () => {
    const save = parseSave(null);
    settleRace(save, raceSummary(5));
    expect(cupRaces(parseSave(JSON.stringify(save)).cup)).toBe(FIRST_CUP);
    expect(cupRaces(parseSave(JSON.stringify({ ...save, cup: { race: 1, pts: save.cup.pts } })).cup)).toBe(CUP_RACES);
  });

  it('gives a save an older build stored before the first race the short cup too', () => {
    const old = { ...parseSave(null), v: undefined, cup: { race: 0, pts: newCup().pts }, sessions: 1 };
    expect(cupRaces(parseSave(JSON.stringify(old)).cup)).toBe(FIRST_CUP);
  });
});

describe('cup goal', () => {
  it('is nothing before the first race, the gap to 3rd after it, and 0 inside the top 3', () => {
    const cup = newCup();
    expect(cupGoal(cup, 0)).toBeNull();
    scoreRace(cup, places(6)); // the rivals took 1-5 and 7-8: 3rd has POINTS[2]
    expect(cupGoal(cup, 0)).toEqual({ gap: POINTS[2] - POINTS[5], line: L.PROMOTE });
    scoreRace(cup, places(1));
    expect(cupGoal(cup, 0)!.gap).toBe(0);
  });

  it('asks for 1st in the last division, which promotes nobody', () => {
    const cup = newCup();
    scoreRace(cup, places(2));
    expect(cupGoal(cup, L.DIVISIONS.length - 1)).toEqual({ gap: POINTS[0] - POINTS[1], line: 1 });
  });

  it('asks for the top 3 in the last division once a top-3 cup would pass the gate', () => {
    const cup = newCup();
    scoreRace(cup, places(5));
    const top = L.DIVISIONS.length - 1;
    expect(cupGoal(cup, top, GATE_AT - 1)).toEqual({ gap: POINTS[2] - POINTS[4], line: L.PROMOTE });
    expect(
      endCup({ ...cup, race: CUP_RACES, pts: cup.pts.map((p, i) => (i === 0 ? POINTS[2] : p)) }, top, 0, 0, GATE_AT - 1)
        .champion,
    ).toBe(true);
  });

  it('is nothing when the races left cannot close the gap', () => {
    const cup = newCup();
    cup.race = CUP_RACES - 1; // only the finale left, worth POINTS[0] * FINALE_PTS at most
    const most = POINTS[0] * FINALE_PTS;
    cup.pts = cup.pts.map((_, i) => (i === 0 ? 0 : i <= 3 ? most + 1 : 0));
    expect(cupGoal(cup, 0)).toBeNull();
    cup.pts = cup.pts.map((_, i) => (i === 0 ? 0 : i <= 3 ? most : 0));
    expect(cupGoal(cup, 0)).toEqual({ gap: most, line: L.PROMOTE });
  });
});

describe('nemesis', () => {
  const z = () => Array.from({ length: C.ROSTER.length + 1 }, () => 0);
  const race = (o: { ko?: [number, number][]; by?: [number, number][]; places?: number[] }) => {
    const r = { koPlayer: z(), koByPlayer: z(), places: o.places ?? [5, 1, 2, 3, 4, 6, 7, 8] };
    for (const [id, n] of o.ko ?? []) r.koPlayer[id] = n;
    for (const [id, n] of o.by ?? []) r.koByPlayer[id] = n;
    return r;
  };
  /** The player home first, everyone else behind: nothing happened between them. */
  const quiet = () => race({ places: [1, 2, 3, 4, 5, 6, 7, 8] });

  it('takes a run of races to name a nemesis, and the tally fades when you leave them alone', () => {
    const f = newFeud();
    // three knockdowns taken (+6) and they finish ahead (+1) every race: seven a race against the fade
    let races = 0;
    let fresh: number | null = null;
    while (fresh === null && races < 20) {
      fresh = settleFeud(f, race({ ko: [[3, 3]] }), 1).fresh;
      races++;
    }
    expect(fresh).toBe(3);
    expect(races).toBeGreaterThan(2); // never in the first couple of races (3.3.46)
    expect(f.nemesis).toEqual({ id: 3, hurt: 0, paid: 0 });
    expect(f.beef[3]).toBe(0);
    // rider 2 was in those races too, never in a fight: its tally fades away again
    f.nemesis = null;
    const had = f.beef[2];
    expect(had).toBeGreaterThan(0);
    for (let i = 0; i < 10; i++) settleFeud(f, quiet(), 1);
    expect(f.beef[2]).toBeLessThan(had);
  });

  it('spreading the bad blood around takes far longer to name one', () => {
    const races = (r: () => ReturnType<typeof race>) => {
      const f = newFeud();
      let n = 0;
      while (f.nemesis === null && n < 40) {
        settleFeud(f, r(), 1);
        n++;
      }
      return n;
    };
    // one rival knocked off three times a race, against the same four knockdowns spread over four rivals
    const onOne = races(() => race({ by: [[3, 3]] }));
    const spread = races(() =>
      race({
        by: [
          [1, 1],
          [2, 1],
          [3, 1],
          [4, 1],
        ],
      }),
    );
    expect(onOne).toBeLessThan(spread);
    expect(spread).toBeGreaterThan(10);
  });

  it('pays revenge and beating them home, and breaks them after BREAK_AT', () => {
    const f = newFeud();
    f.nemesis = { id: 4, hurt: 0, paid: 0 };
    f.beef[2] = 20;
    const first = [1, 2, 3, 4, 5, 6, 7, 8];
    const beat = () => settleFeud(f, race({ by: [[4, 1]], places: first }), 1);
    let out = settleFeud(f, race({ by: [[4, 2]], ko: [[4, 1]], places: first }), 2);
    expect(out).toMatchObject({ vs: 4, revenge: 2, ahead: true, beaten: true, broken: false });
    expect(out.cash).toBe((2 * REVENGE_PAY + AHEAD_PAY) * 2);
    expect(f.nemesis).toEqual({ id: 4, hurt: 1, paid: 1 });
    // knocked off but home first: bounty, no progress
    out = settleFeud(f, race({ by: [[4, 3]], places: [8, 1, 2, 3, 4, 5, 6, 7] }), 1);
    expect(out).toMatchObject({ revenge: 3, ahead: false, beaten: false, cash: 3 * REVENGE_PAY });
    // ahead without a knockdown: no progress either
    expect(settleFeud(f, race({ places: first }), 1).beaten).toBe(false);
    expect(f.nemesis!.paid).toBe(1);
    for (let i = 1; i < BREAK_AT - 1; i++) expect(beat().broken).toBe(false);
    const had = f.beef[2];
    out = beat();
    expect(out.broken).toBe(true);
    expect(out.cash).toBe(REVENGE_PAY + AHEAD_PAY + BREAK_PAY);
    expect(out.fresh).toBeNull(); // not straight after a break, whatever bad blood is lying around
    expect([f.nemesis, f.broken]).toEqual([null, 1]);
    // breaking one cools the whole field down, so the next takes a while to come (3.3.46)
    expect(f.beef[2]).toBeLessThanOrEqual(Math.floor(had * COOL));
    expect(settleFeud(f, quiet(), 1).fresh).toBeNull();
  });

  it("counts the player's own knockdowns as bad blood instead of cancelling it out", () => {
    const f = newFeud();
    settleFeud(f, race({ by: [[5, 3]], places: [1, 2, 3, 4, 5, 6, 7, 8] }), 1);
    expect(f.beef[5]).toBe(3); // three knockdowns given, none taken, home first: still a rivalry
  });
});

describe('career settlement, seasons and the garage', () => {
  const summary = raceSummary;

  /**
   * 3.3.79: the showing off is paid into a purse of its own. The race's own total must not count it, the
   * save's cash must not see it, and the fines must come off the race money rather than off the show.
   */
  it('pays the showing off into the show purse, not into the race money', () => {
    const save = parseSave(null);
    const s = settleRace(save, summary(1, { nearPay: 75, chainPay: 40, stuntPay: 300, fines: 50 }));
    expect(s.show).toBe(415);
    expect(save.show).toBe(415);
    expect(s.earned).toBe(s.prize - 50 + s.feud.cash);
    expect(save.cash).toBe(s.earned);
    // and it piles up across races, because only the wardrobe can take it out again
    settleRace(save, summary(4, { nearPay: 25 }));
    expect(save.show).toBe(440);
  });

  it('pays the race at the stage purse and moves the cup on', () => {
    const save = parseSave(null);
    save.tier = 1;
    const s = settleRace(save, summary(1, { kos: 2, fines: 50 }));
    expect(s.prize).toBe(Math.round(C.PRIZE[0] * L.stage(0, 1).prize));
    expect(s.earned).toBe(s.prize + 2 * C.KO_BONUS - 50 + s.feud.cash);
    expect(save.cash).toBe(s.earned);
    expect(save.races).toBe(1);
    expect(save.cup.race).toBe(1);
    expect(s.end).toBeNull();
  });

  it('starts the next season at the first division after the top title, and stops at the last', () => {
    const save = parseSave(null);
    save.div = L.DIVISIONS.length - 1;
    save.cup = newCup(); // past the short first cup
    let s: ReturnType<typeof settleRace> | undefined;
    for (let i = 0; i < CUP_RACES; i++) s = settleRace(save, summary(1));
    expect(s!.end!.champion).toBe(true);
    expect(s!.end!.nextTier).toBe(true);
    expect(save.tier).toBe(1);
    expect(save.div).toBe(0);
    expect(save.titles).toBe(1);
    expect(save.cup.race).toBe(0);

    save.tier = L.TIERS.length - 1;
    save.div = L.DIVISIONS.length - 1;
    for (let i = 0; i < CUP_RACES; i++) s = settleRace(save, summary(1));
    expect(s!.end!.champion).toBe(true);
    expect(s!.end!.nextTier).toBe(false);
    expect(save.tier).toBe(L.TIERS.length - 1);
    expect(save.div).toBe(L.DIVISIONS.length - 1);
    expect(save.endless).toBe(1);
  });

  it('raises the stakes with every title past the career', () => {
    const save = parseSave(null);
    save.tier = L.TIERS.length - 1;
    save.div = L.DIVISIONS.length - 1;
    const base = L.stage(save.div, save.tier);
    for (let n = 1; n <= 3; n++) for (let i = 0; i < CUP_RACES; i++) settleRace(save, summary(1));
    expect(save.endless).toBe(3);
    const st = L.stage(save.div, save.tier, save.endless);
    expect(st.name).toBe(`${base.name} +3`);
    expect(st.top).toBeGreaterThan(base.top);
    expect(st.prize).toBeGreaterThan(base.prize);
    expect(st.hp).toBe(base.hp + 1);
    // the +N is the last season's only
    expect(L.stage(0, 0, 5)).toEqual(L.stage(0, 0));
    // a lost cup holds the level
    for (let i = 0; i < CUP_RACES; i++) settleRace(save, summary(8));
    expect(save.endless).toBe(3);
  });

  it('caps upgrades per season and names the season that opens the next level', () => {
    const save = parseSave(null);
    save.cash = 1e7;
    while (buyUpgrade(save, 'top'));
    expect(save.up.top).toBe(L.UPGRADE_CAP[0].top);
    expect(upgradePrice(save, 'top')).toBeNull();
    expect(upgradeLock(save, 'top')).toBe(L.TIERS[1].name);
    save.tier = L.TIERS.length - 1;
    while (buyUpgrade(save, 'top'));
    expect(save.up.top).toBe(L.UPGRADE_MAX.top);
    expect(upgradeLock(save, 'top')).toBeNull();
  });

  it('opens rides by rung, buys them once and swaps between owned ones for free', () => {
    const save = parseSave(null);
    const v = 1;
    expect(rideState(save, 0)).toBe('riding');
    expect(rideState(save, v)).toBe('locked');
    expect(chooseRide(save, v)).toBe(false);
    save.div = L.VEHICLES[v].rung;
    expect(rideState(save, v)).toBe('buy');
    expect(chooseRide(save, v)).toBe(false); // no cash
    save.cash = L.VEHICLES[v].price + 5;
    expect(chooseRide(save, v)).toBe(true);
    expect(save.cash).toBe(5);
    expect(save.garage).toEqual({ cur: v, owned: [0, v] });
    expect(chooseRide(save, 0)).toBe(true);
    expect(rideState(save, v)).toBe('owned');
    expect(chooseRide(save, v)).toBe(true);
    expect(save.cash).toBe(5);
  });

  it('reads old saves without seasons or a garage, and clamps bad ones', () => {
    const old = parseSave(JSON.stringify({ cash: 900, up: { top: 9, steer: 2, hp: 1 }, div: 3 }));
    expect(old.tier).toBe(0);
    expect(old.garage).toEqual({ cur: 0, owned: [0] });
    expect(old.up.top).toBe(L.UPGRADE_MAX.top > 9 ? 9 : L.UPGRADE_MAX.top);
    const bad = parseSave(
      JSON.stringify({ tier: 99, up: { top: 99 }, garage: { cur: 3, owned: [2, 2, 99, -1, 'x'] } }),
    );
    expect(bad.tier).toBe(L.TIERS.length - 1);
    expect(bad.up.top).toBe(L.UPGRADE_MAX.top);
    expect(bad.garage).toEqual({ cur: 0, owned: [0, 2] });
  });

  // G10: the promotion itself is in src/rebirth.test.ts
  it('pays every race and cup by the class, and stops with the last one', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 9, -3].map(rebornPay)).toEqual([1, 1.7, 2.8, 5, 8.2, 12, 19, 19, 1]);
    const pay = (reborn: number) => {
      const s = parseSave(null);
      s.reborn = reborn;
      return settleRace(s, raceSummary(1)).prize;
    };
    expect(pay(2)).toBe(Math.round(pay(0) * 2.8));
  });
});

describe('§3.3.209: a bare race, ridden without the lab rules', () => {
  const save = (of: number, race: number, reborn = 3) => {
    const s = parseSave(null);
    s.reborn = reborn;
    s.cup.of = of;
    s.cup.race = race;
    return s;
  };
  it('is paid at class D, the class it was ridden in, the cup it ends as well', () => {
    const plain = settleRace(save(4, 3, 0), raceSummary(1));
    const full = settleRace(save(4, 3), raceSummary(1));
    const bare = settleRace(save(4, 3), raceSummary(1, { bare: true }));
    expect(bare.prize).toBe(plain.prize);
    expect(bare.end?.bonus).toBe(plain.end?.bonus);
    expect(full.prize).toBeGreaterThan(plain.prize);
  });

  it('never wins the skip it was started as: that is asked for again, at no cost', () => {
    expect(settleRace(save(1, 0), raceSummary(1)).end).not.toBeNull();
    const s = save(1, 0);
    expect(settleRace(s, raceSummary(1, { bare: true })).end).toBeNull();
    expect(s.cup.race).toBe(0);
    expect(cupRaces(s.cup)).toBeGreaterThan(1);
  });
});
