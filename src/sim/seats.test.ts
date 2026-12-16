// §3.3.138 (T14): a race with several human seats, run headless with a bot in every seat.

import { describe, expect, it } from 'vitest';
import * as C from './config';
import { TICK_HZ, TIME_CAP_S } from './config';
import { botInput } from './bot';
import { hashState } from './hash';
import { Recorder, playReplay, type Replay } from './replay';
import { World } from './world';
import { CLUSTER_GAP } from './traffic';
import { fromNet, NET, packNet, quantize, toNet, unpackNet } from './netInput';
import { gone, seatRider } from './seats';
import type { SimEvent, WorldOpts } from './types';

const CAP = (TIME_CAP_S + 30) * TICK_HZ;

const multi = (n: number, extra: Partial<WorldOpts> = {}): WorldOpts => ({
  seed: 7,
  upgrades: { top: 1, steer: 1, hp: 1 },
  div: 1,
  tier: 1,
  vehicle: 0,
  seats: Array.from({ length: n - 1 }, (_, k) => ({
    vehicle: k % 3,
    upgrades: { top: k, steer: 0, hp: 2 },
  })),
  ...extra,
});

interface Run {
  w: World;
  hash: string;
  replay: Replay;
  events: SimEvent[];
}

/** A race with a bot on every seat; `each` may change a seat's input after the bot set it. */
function race(opts: WorldOpts, each?: (w: World) => void): Run {
  const w = new World(opts);
  const rec = new Recorder(opts);
  const events: SimEvent[] = [];
  while (!w.over && w.tick < CAP) {
    for (let k = 0; k < w.seatCount; k++) botInput(w, 0.8, true, false, k);
    each?.(w);
    rec.capture(w);
    w.step();
    events.push(...w.events);
    w.events.length = 0;
  }
  return { w, hash: hashState(w), replay: rec.finish(w), events };
}

const racers = (w: World) => w.riders.filter((r) => !r.thug && !r.ally);

describe('multiplayer seats', () => {
  const runs = new Map<number, Run>();
  const run = (n: number) => {
    if (!runs.has(n)) runs.set(n, race(multi(n)));
    return runs.get(n)!;
  };

  it('lines up every human and fills the other places with AI', () => {
    for (const n of [2, 3, 4, 8]) {
      const w = new World(multi(n));
      expect(w.seatCount).toBe(n);
      const rs = racers(w);
      expect(rs.length).toBe(C.ROSTER.length + 1);
      expect(rs.filter((r) => r.isPlayer).length).toBe(n);
      for (let k = 0; k < n; k++) expect(seatRider(w, k).isPlayer).toBe(true);
      // no two riders on the same spot of the grid
      const spots = new Set(rs.map((r) => `${r.x},${r.z}`));
      expect(spots.size).toBe(rs.length);
      // nobody holds a grudge in multiplayer, and the solo extras stay home
      expect(w.grudges.size).toBe(0);
      expect(w.nemesis).toBe(-1);
      expect(w.riders.some((r) => r.ally)).toBe(false);
    }
  });

  it('keeps single player a single seat', () => {
    const w = new World({ seed: 7 });
    expect(w.seatCount).toBe(1);
    expect(w.more).toBeUndefined();
    expect(w.seat(0)).toBe(w);
  });

  for (const n of [2, 3, 4]) {
    it(`runs ${n} bot seats to the end, the same twice, and replays it`, () => {
      const a = run(n);
      expect(a.w.over).toBe(true);
      const b = race(multi(n));
      expect([b.hash, b.w.tick]).toEqual([a.hash, a.w.tick]);
      const r = JSON.parse(JSON.stringify(a.replay)) as Replay;
      const out = playReplay(r);
      expect(out.ok).toBe(true);
      expect(out.hash).toBe(a.hash);
    });
  }

  it('ends once every human has finished', () => {
    const { w } = run(3);
    for (let k = 0; k < 3; k++) expect(seatRider(w, k).finished || w.tick >= TIME_CAP_S * TICK_HZ).toBe(true);
  });

  it('places everyone, humans and AI alike, 1..8 with no ties', () => {
    const w = new World(multi(4));
    for (let i = 0; i < 40 * TICK_HZ; i++) {
      for (let k = 0; k < 4; k++) botInput(w, 0.8, true, false, k);
      w.step();
      w.events.length = 0;
    }
    const places = racers(w)
      .map((r) => w.placeOf(r))
      .sort((x, y) => x - y); // numbers, for the check only
    expect(places).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(w.standing).toBe(w.placeOf(w.player));
  });

  it("keeps each human's score on their own seat and tags their events", () => {
    const { w, events } = run(4);
    const ids = Array.from({ length: 4 }, (_, k) => seatRider(w, k).id);
    let kos = 0;
    for (let k = 0; k < 4; k++) kos += w.seat(k).kos;
    expect(kos).toBeGreaterThan(0);
    const mine = events.filter((e) => 'by' in e && e.by !== undefined);
    expect(mine.length).toBeGreaterThan(0);
    for (const e of mine) expect(ids).toContain((e as { by: number }).by);
  });

  it('rides every human at the same upgrades when the race says even', () => {
    const stats = (o: WorldOpts) => {
      const w = new World(o);
      return [0, 1, 2].map((k) => seatRider(w, k)).map((r) => [r.top, r.steer, r.maxHp]);
    };
    const even = stats(multi(3, { even: true }));
    // whatever each human brought, the race rides them at one level
    expect(stats(multi(3, { even: true, upgrades: { top: 9, steer: 0, hp: 9 } }))).toEqual(even);
    expect(stats(multi(3))).not.toEqual(even);
    // ...and a single player race ignores the switch
    const solo = new World({
      seed: 7,
      upgrades: { top: 0, steer: 0, hp: 0 },
      even: true,
    }).player;
    expect(solo.top).toBe(new World({ seed: 7, upgrades: { top: 0, steer: 0, hp: 0 } }).player.top);
  });

  it('takes a human who leaves off the road and ends the race without waiting for them', () => {
    const at = 20 * TICK_HZ;
    const a = race(multi(3), (w) => {
      if (w.tick >= at) w.seat(2).input.leave = true;
    });
    const left = seatRider(a.w, 2);
    expect(gone(left)).toBe(true);
    expect(left.finished).toBe(false);
    expect(a.w.over).toBe(true);
    expect(a.w.placeOf(seatRider(a.w, 0))).toBeLessThan(9);
    // ...and the leaving is in the replay
    expect(playReplay(JSON.parse(JSON.stringify(a.replay)) as Replay).ok).toBe(true);
  });

  it('keeps traffic around humans who are far apart', () => {
    let both = 0;
    race(multi(2), (w) => {
      const s = w.seat(1).input; // seat 1 crawls along behind
      s.brake = w.tick % 3 !== 0;
      const [h0, h1] = [seatRider(w, 0), seatRider(w, 1)];
      if (h0.finished || h0.z - h1.z < CLUSTER_GAP + 100 || w.tick % 30 !== 0) return;
      const near = (z: number) => w.cars.some((c) => c.z > z && c.z < z + C.TRAFFIC.ahead + 120);
      if (near(h0.z) && near(h1.z)) both++;
    });
    expect(both).toBeGreaterThan(5);
  });
});

describe('the wire format', () => {
  it('round-trips an input through its quantized form', () => {
    const inp = {
      targetX: 1.234567,
      steer: -0.5,
      brake: true,
      attack: false,
      charge: true,
      taunt: true,
    };
    quantize(inp);
    expect(inp.targetX).toBe(1.23);
    expect(inp.steer).toBe(Math.round(-0.5 * 127) / 127);
    const again = { ...inp };
    quantize(again);
    expect(again).toEqual(inp);
    const n = toNet(3, 99, { ...inp, targetX: null });
    expect(n.bits & NET.bit.drag).toBe(0);
    expect(unpackNet(JSON.parse(JSON.stringify(packNet(n))))).toEqual(n);
    const back = { ...inp };
    fromNet(n, back);
    expect(back.targetX).toBeNull();
  });

  it('presses a tap on its own tick only; a held input keeps its steering, brake and charge', () => {
    const n = toNet(0, 5, { targetX: -2, steer: 0, brake: true, attack: true, charge: true, taunt: true });
    const inp = { targetX: null as number | null, steer: 0, brake: false, attack: false, charge: false, taunt: false };
    fromNet(n, inp, false);
    expect(inp).toEqual({ targetX: -2, steer: 0, brake: true, attack: false, charge: true, taunt: false });
    fromNet(n, inp);
    expect(inp.attack && inp.taunt).toBe(true);
    expect(NET.taps).toBe(NET.bit.attack | NET.bit.taunt);
  });

  it('turns away anything out of range', () => {
    for (const bad of [
      null,
      [0, 0, 0, 0],
      [8, 0, 0, 0, 0],
      [0, 0, 0, 0, 0], // tick 0 is the start: no input drives it
      [0, 1, 1501, 0, 0],
      [0, 1, 0, 128, 0],
      [0, 1, 0, 0, 64],
      [0, 1, 0.5, 0, 0],
      ['0', 1, 0, 0, 0],
    ])
      expect(unpackNet(bad)).toBeNull();
  });
});
