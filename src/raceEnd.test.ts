import { describe, expect, it, vi } from 'vitest';
import * as C from './sim/config';
import { botInput } from './sim/bot';
import { World } from './sim/world';
import { FIRST_CUP } from './cup';
import { parseSave, type Save } from './meta';
import { CHAIN_LINKS, today } from './daily';
import { DOUBLE_CAP, countAd } from './adCap';

/** The host: a race must settle the same whether or not there is a Bridge, a board or an ad to offer. */
const host = vi.hoisted(() => ({ scores: [] as number[], saved: [] as string[], ad: false }));
vi.mock('./saveStore', async (orig) => {
  const m = await orig<typeof import('./saveStore')>();
  const store = new m.SaveStore();
  store.write = (json: string) => {
    host.saved.push(json);
  };
  return { ...m, store };
});
vi.mock('./platform', async (orig) => ({
  ...(await orig<typeof import('./platform')>()),
  track: () => {},
  submitScore: (_b: string, n: number) => {
    host.scores.push(n);
  },
  rewardedReady: () => host.ad,
}));

const { labEnd, settleWorld } = await import('./raceEnd');
const { lab } = await import('./lab/core/run');
const { gapOf } = await import('./lab/core/gap');
const { coreOf } = await import('./lab/core/state');
// what a settlement fetches is here before it asks: a busy machine takes over a second to read it in, and since X02
// the first race no longer waits for the lab meanwhile
await import('./raceTally');

/** A bot race run to the finish, with the save it should be paid into. */
function raced(opts: ConstructorParameters<typeof World>[0] = { seed: 7 }): { w: World; save: Save } {
  const w = new World(opts);
  while (!w.over && w.tick < 400 * C.TICK_HZ) {
    botInput(w);
    w.step();
    w.events.length = 0;
  }
  return { w, save: parseSave(null) };
}

describe('a cup race settles into the save', () => {
  it('pays the race, the day and nothing else into the cash, and counts the race', async () => {
    host.scores.length = 0;
    host.saved.length = 0;
    const { w, save } = raced();
    const res = settleWorld(save, w, 2);
    const achPay = res.ach.reduce((n, a) => n + a.pay, 0);
    expect(res.ach.length).toBeGreaterThan(0); // the first race always wins one
    expect(save.cash).toBe(res.earned + res.daily.cash + res.daily.firstWin + achPay);
    expect(save.races).toBe(1);
    expect(save.best).toBe(res.place);
    expect(save.life.kos).toBe(w.kos);
    expect(save.carry).toBeNull(); // a weapon bought for this race is spent
    await res.lab;
    await vi.waitFor(() => expect(host.saved.length).toBe(1)); // written once, after everything is paid (raceStore.test.ts)
    expect(host.scores).toEqual([save.life.kos]);
  });

  it("tells what the race opened (S09, T06): the day's challenges on the first race, rides on the third", () => {
    const { w, save } = raced();
    const res = settleWorld(save, w, 0);
    expect(save.races).toBe(1);
    expect(res.news).toContainEqual({ kind: 'sys', sys: 'daily' });
    save.races = 2;
    expect(settleWorld(save, raced().w, 0).news).toContainEqual({ kind: 'sys', sys: 'rides' });
  });

  it('reports the race the results screen draws', () => {
    const { w, save } = raced();
    const res = settleWorld(save, w, 0);
    expect(res.place).toBe(w.player.place);
    expect(res.total).toBe(w.racers);
    expect(res.kos).toBe(w.kos);
    expect(res.koBonus).toBe(w.kos * C.KO_BONUS);
    expect(res.shoveBonus).toBe(w.shoves * C.SHOVE_BONUS);
    expect(res.time).toBe(w.time);
    expect(res.earned).toBeGreaterThanOrEqual(0);
    expect(res.league.races).toBe(FIRST_CUP); // a new career's first cup
    expect(res.league.race).toBe(1);
    expect(res.league.table.filter((r) => r.me).length).toBe(1);
    expect(res.league.table.every((r) => r.name.length > 0)).toBe(true);
    expect(res.grudges.length).toBe(save.grudges.length);
  });

  it('keeps the thugs out of the league table', () => {
    const { w, save } = raced({ seed: 3, div: 3 });
    const res = settleWorld(save, w, 1);
    expect(w.riders.some((r) => r.thug)).toBe(true); // the later divisions send them
    expect(res.league.table.length).toBe(C.ROSTER.length + 1);
    expect(res.total).toBe(w.racers);
  });

  it('offers to double only what was actually won, and only when an ad is there', () => {
    host.ad = false;
    const a = raced();
    expect(settleWorld(a.save, a.w, 0).double).toBe(0);

    host.ad = true;
    const b = raced();
    const res = settleWorld(b.save, b.w, 0);
    expect(res.double).toBe(res.earned > 0 ? res.earned : 0);
    expect(res.doubled).toBe(false);
    host.ad = false;
  });

  it("T13: a day's doubles spent hide the offer; the next UTC day brings it back", () => {
    host.ad = true;
    const a = raced();
    for (let i = 0; i < DOUBLE_CAP.double_cash; i++) countAd(a.save, 'double_cash');
    const spent = settleWorld(a.save, a.w, 0);
    expect(spent.earned).toBeGreaterThan(0);
    expect(spent.double).toBe(0);

    const b = raced();
    for (let i = 0; i < DOUBLE_CAP.double_cash; i++) countAd(b.save, 'double_cash');
    (b.save.mon.ads as { day: number }).day = today() - 1; // yesterday's count
    expect(settleWorld(b.save, b.w, 0).double).toBeGreaterThan(0);
    host.ad = false;
  });

  it('scores the day’s challenges at the division it was raced in', () => {
    const { w, save } = raced();
    const res = settleWorld(save, w, 3);
    expect(res.daily.rows.length).toBeGreaterThan(0);
    expect(res.daily.cash).toBeGreaterThanOrEqual(0);
    expect(res.daily.done.every((k) => res.daily.rows.some((r) => r.kind === k && r.done))).toBe(true);
    // the race's own numbers went in -- each of the day's three, by what the race actually did. (It used
    // to be `some(p > 0)` whenever the player landed a hit, which only held while a day happened to draw a
    // challenge the race fed: seed 7 lands 18 knockdowns on a day asking for grudges, shoves and near misses.)
    const got: Record<string, number> = {
      kos: w.kos,
      shoves: w.shoves,
      podium: w.player.place <= 3 ? 1 : 0,
      near: w.flair.near,
      races: 1,
      chain: w.flair.best >= CHAIN_LINKS ? 1 : 0,
      grudge: w.grudgeKos + w.revenge,
    };
    for (const r of res.daily.rows) expect(r.prog).toBe(Math.min(r.goal, got[r.kind]));
  });

  it('settles two races in a row without losing the first', () => {
    const { w, save } = raced();
    const one = settleWorld(save, w, 0);
    const cashAfterOne = save.cash;
    const two = raced({ seed: 11 });
    const res = settleWorld(save, two.w, 0);
    expect(save.races).toBe(2);
    expect(res.league.race).toBe(2);
    expect(save.cash).toBe(
      cashAfterOne + res.earned + res.daily.cash + res.daily.firstWin + res.ach.reduce((n, a) => n + a.pay, 0),
    );
    expect(save.life.kos).toBe(one.kos + res.kos);
  });
});

describe('the crash lab at the flag (G01)', () => {
  it('has its say after the race is paid, before the save is stored', async () => {
    host.saved.length = 0;
    const { w, save } = raced();
    save.races = 1; // the race whose end opens the first door
    const res = settleWorld(save, w, 2);
    expect(host.saved.length).toBe(0);
    const before = JSON.stringify(save);
    const end = await res.lab;
    if (lab.any) return expect(end).toMatchObject({ finish: { kind: 'cup', share: 1, falls: 2, place: res.place } });
    // no department is built: nothing settled, nothing stored, the save as it was
    expect([end, host.saved.length, JSON.stringify(save)]).toEqual([null, 0, before]);
    expect(await labEnd(save, 'launch', { w: null, falls: 0, paid: 5 })).toBeNull();
  });

  // X02: a new player's first race fetches none of the lab
  it('has no part in the first race, and leaves nothing out by it', async () => {
    host.saved.length = 0;
    const settle = vi.spyOn(lab, 'settle');
    const { w, save } = raced();
    const res = settleWorld(save, w, 2);
    expect(await res.lab).toBeNull();
    await vi.waitFor(() => expect(host.saved.length).toBe(1)); // the race and its counts are stored all the same
    expect(settle).not.toHaveBeenCalled();
    // what it would have come to: nothing (the shared record is filled in by whoever reads it first)
    expect(coreOf(save).played).toBe(0);
    const before = JSON.stringify(save);
    const end = await lab.settle(save, 'cup', { w, falls: 2, paid: res.earned }, Date.now());
    if (!end) throw new Error('not settled');
    expect(end.notes.map((n) => n.shell.id)).toEqual(['core']); // the row of what is missing, which has nothing to say
    expect(gapOf(lab, save, 'cup', end.finish.now)).toBeNull();
    expect(JSON.stringify(save)).toBe(before);
    settle.mockRestore();
  });

  // X02: the numbers of the audit were 580 against 3,517, and not a word about it
  it('says so when the rules did not come, and pays no part of it later', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const full = lab.rules;
    const { w, save } = raced();
    save.races = 60;
    Object.assign(lab, { rules: new Map() });
    const net = vi.spyOn(lab, 'preload').mockResolvedValue();
    const cut = await settleWorld(save, w, 0).lab;
    expect(cut?.base).toBe(true);
    expect(save.lab.box).toBeUndefined();
    const purse = () => JSON.stringify([save.cash, save.show, save.lab]);
    const paid = purse();
    net.mockRestore();
    Object.assign(lab, { rules: full }); // they come in after all: what was paid stays as it was
    await vi.advanceTimersByTimeAsync(10_000);
    expect(purse()).toBe(paid);
    // and the next race is settled in full, once, by the same rules as anybody's
    const one = raced({ seed: 11 }).w;
    const end = await settleWorld(save, one, 0).lab;
    expect(end?.base).toBeUndefined();
    expect(end?.notes.map((n) => n.shell.id)).toContain('archive');
    vi.useRealTimers();
  });

  it('gives the first crate with race 2, which opens the bay, and gives it once', async () => {
    const { w, save } = raced();
    await settleWorld(save, w, 0).lab;
    expect(save.lab.box).toBeUndefined();
    const end = await settleWorld(save, raced({ seed: 11 }).w, 0).lab;
    expect(end?.base).toBeUndefined();
    expect(end?.notes.map((n) => n.shell.id)).toContain('box');
    expect(save.lab.box).toMatchObject({ have: { paper: 1 }, toward: 0 });
    await settleWorld(save, raced({ seed: 12 }).w, 0).lab;
    expect(save.lab.box).toMatchObject({ have: { paper: 1 }, toward: 1 }); // one race toward the next
  });
});
