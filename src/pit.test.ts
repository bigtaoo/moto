import { describe, it, expect } from 'vitest';
import { parseSave } from './meta';
import { settleRace, type RaceSummary } from './career';
import { buy, can, cleanCap, insureCap, kosNeed, PIT, pitOf, plateOn, price, sign, stakeOf, SIM_READY } from './pit';
import { today } from './daily';
import * as C from './sim/config';

const race = (place: number, extra: Partial<RaceSummary> = {}): RaceSummary => ({
  place,
  kos: 0,
  grudgeKos: 0,
  shoves: 0,
  nearPay: 0,
  chainPay: 0,
  fines: 0,
  grudges: [],
  places: [place, ...Array.from({ length: C.ROSTER.length }, (_, i) => (i + 1 < place ? i + 1 : i + 2))],
  koPlayer: Array(C.ROSTER.length + 1).fill(0),
  koByPlayer: Array(C.ROSTER.length + 1).fill(0),
  ...extra,
});
const rich = () => {
  const s = parseSave(null);
  s.cash = 1e6;
  s.show = 1e6;
  return s;
};

describe('the pit', () => {
  it('prices every service by where the career stands, and higher after a rebuild', () => {
    const s = rich();
    const at = (f: () => number) => f();
    const first = { ins: price(s, 'insure'), fx: price(s, 'fx'), stake: stakeOf(s) };
    s.tier = 2;
    s.div = 4;
    const legend = { ins: price(s, 'insure'), fx: price(s, 'fx'), stake: stakeOf(s) };
    expect(legend.ins).toBeGreaterThan(first.ins * 5);
    expect(legend.fx).toBeGreaterThan(first.fx * 2);
    s.endless = 2;
    expect(at(() => stakeOf(s))).toBeGreaterThan(legend.stake);
    s.endless = 0;
    s.reborn = 2;
    expect(stakeOf(s)).toBeGreaterThan(legend.stake);
    expect(price(s, 'insure')).toBe(legend.ins); // fines do not grow with the rebuilds
  });

  it('sells each service again after the race it was for, from the right purse', () => {
    const s = rich();
    const cash = s.cash;
    expect(buy(s, 'insure')).toBe(true);
    expect(s.cash).toBe(cash - price(s, 'insure'));
    expect(can(s, 'insure')).toBe(false);
    const show = s.show;
    expect(buy(s, 'fx')).toBe(true);
    expect(buy(s, 'intro')).toBe(true);
    expect(s.show).toBe(show - price(s, 'fx') - price(s, 'intro'));
    const out = settleRace(s, race(2)).pit!;
    expect(out.fx).toBe(true);
    expect(s.pit).toEqual({ pace: 0 }); // only the knockdown pace stays
    expect(can(s, 'insure') && can(s, 'fx') && can(s, 'intro')).toBe(true);
    expect(settleRace(s, race(2)).pit).toBeNull();
  });

  it('pays the fines back, or the dent when there were none, but never more than the race paid', () => {
    const s = rich();
    buy(s, 'insure');
    const before = s.cash;
    const st = settleRace(s, race(1, { fines: 90 }));
    expect(st.pit!.cash).toBe(90);
    expect(s.cash).toBe(before + st.earned + 90);
    // a run of tickets: one full-heat ticket back, no more
    buy(s, 'insure');
    expect(settleRace(s, race(1, { fines: 1000 })).pit!.cash).toBe(insureCap(s));
    // the dent: a knocked-down tier-1 ride wears, insurance takes it back
    s.tier = 1;
    buy(s, 'insure');
    const ko = Array(C.ROSTER.length + 1).fill(0);
    ko[1] = 3;
    const wear = s.wear;
    settleRace(s, race(5, { koPlayer: ko }));
    expect(s.wear).toBe(wear);
  });

  it('holds a sponsor deal over its races: paid if it holds, the stake gone if it breaks', () => {
    const s = rich();
    const cash = s.cash;
    expect(sign(s, 'podium')).toBe(true);
    const d = s.pit.deal!;
    expect(s.cash).toBe(cash - d.stake);
    expect(sign(s, 'kos')).toBe(false); // one at a time
    let paid = 0;
    for (let i = 0; i < PIT.races; i++) paid += settleRace(s, race(2)).pit!.cash;
    expect(paid).toBe(d.pay);
    expect(d.pay).toBeGreaterThan(d.stake * 2);
    expect(s.pit.deal).toBeUndefined();
    // clean (T07): every race's fines under one ticket -- a pullover or two keeps it, running breaks it
    sign(s, 'clean');
    settleRace(s, race(1, { fines: cleanCap(s) - 10 }));
    expect(s.pit.deal?.kind).toBe('clean');
    expect(settleRace(s, race(1, { fines: cleanCap(s) })).pit!.cash).toBe(0);
    expect(s.pit.deal).toBeUndefined();
    sign(s, 'kos');
    for (let i = 0; i < PIT.races; i++) settleRace(s, race(6, { kos: 3 }));
    expect(s.pit.deal).toBeUndefined();
  });

  it("sets the knockdown deal from the player's own pace", () => {
    const brawler = rich();
    for (let i = 0; i < 20; i++) settleRace(brawler, race(4, { kos: 9 }));
    expect(brawler.pit.pace).toBe(90);
    expect(kosNeed(brawler)).toBe(Math.round(27 * PIT.kosOver)); // 3 races x 9 a race, under the pace (T07)
    const racer = rich();
    for (let i = 0; i < 20; i++) settleRace(racer, race(2, { kos: 1 }));
    expect(kosNeed(racer)).toBe(PIT.kosMin);
    // the target is fixed when signed: a brawler who falls well off their pace loses, one who keeps it is paid
    sign(brawler, 'kos');
    const need = brawler.pit.deal!.need;
    expect(need).toBe(kosNeed(brawler));
    let paid = 0;
    for (let i = 0; i < PIT.races; i++)
      paid += settleRace(brawler, race(4, { kos: i === 2 ? need - 2 * 7 - 1 : 7 })).pit!.cash;
    expect(paid).toBe(0);
    sign(brawler, 'kos');
    const d = brawler.pit.deal!;
    for (let i = 0; i < PIT.races; i++) paid += settleRace(brawler, race(4, { kos: 9 })).pit!.cash;
    expect(paid).toBe(d.pay);
  });

  it('runs the nameplate a week, and a second week on top of the first', () => {
    const s = rich();
    buy(s, 'plate');
    expect(plateOn(s)).toBe(true);
    expect(s.pit.plate).toBe(today() + PIT.plateDays);
    buy(s, 'plate');
    expect(s.pit.plate).toBe(today() + 2 * PIT.plateDays);
    settleRace(s, race(3));
    expect(plateOn(s)).toBe(true);
  });

  it('has the bribe and the teammate on the shelf once the race can do them', () => {
    const s = rich();
    expect(can(s, 'bribe')).toBe(SIM_READY);
    expect(can(s, 'mate')).toBe(SIM_READY);
    expect(price(s, 'mate')).toBeGreaterThan(0);
  });

  it('G13: remembers that a teammate was hired once, after his race and past a bad save', () => {
    const s = rich();
    expect(s.pit.hired).toBeUndefined();
    buy(s, 'insure');
    expect(s.pit.hired).toBeUndefined();
    buy(s, 'mate');
    settleRace(s, race(3));
    expect(s.pit.mate).toBeUndefined();
    expect(parseSave(JSON.stringify(s)).pit.hired).toBe(true);
    s.pit.hired = 'yes' as unknown as boolean;
    expect(pitOf(s).hired).toBeUndefined();
  });

  it('clears what a bad save put in the pit', () => {
    const s = parseSave(JSON.stringify({ v: 2, pit: { insure: 'yes', plate: -3, deal: { kind: 'rob', left: 2 } } }));
    expect(can(s, 'insure')).toBe(false); // no cash, but nothing armed either
    expect(s.pit).toEqual({});
  });
});
