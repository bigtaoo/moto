import { describe, expect, it } from 'vitest';
import type { FrameBatch, NetInput } from '../../server/mpProtocol';
import { hashState } from '../sim/hash';
import { World } from '../sim/world';
import { NetInputSource } from './inputSource';
import { netOpts } from './opts';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** What a relay would send for a race of `n`: 3-tick pulses, inputs that change now and then, a leave. */
function log(n: number, pulses: number, seed = 3): FrameBatch[] {
  const r = rng(seed);
  const out: FrameBatch[] = [];
  for (let p = 1; p <= pulses; p++) {
    const ins: NetInput[] = [];
    for (let t = p * 3 - 2; t <= p * 3; t++)
      for (let seat = 0; seat < n; seat++)
        if (r() < 0.15) {
          const drag = r() < 0.5;
          ins.push({
            seat,
            tick: t,
            tx: drag ? Math.round(r() * 800 - 400) : 0,
            steer: drag ? 0 : Math.round(r() * 254 - 127),
            bits: (drag ? 32 : 0) | (r() < 0.3 ? 2 : 0) | (r() < 0.2 ? 1 : 0),
          });
        }
    const b: FrameBatch = { to: p * 3, ins };
    if (p === 120) b.left = [{ seat: 1, tick: p * 3 }];
    out.push(b);
  }
  return out;
}

describe('NetInputSource (T16, §3.3.141)', () => {
  it('steps a world only onto confirmed ticks', () => {
    const src = new NetInputSource(2);
    const w = new World(netOpts({ seed: 5, humans: [0, 1] }));
    const c = src.cursor();
    expect(src.feed(w, c)).toBe(false);
    src.add({ to: 3, ins: [] });
    let n = 0;
    while (src.feed(w, c)) {
      w.step();
      n++;
    }
    expect(n).toBe(3);
    expect(w.tick).toBe(3);
  });

  it("holds a seat's input but counts a tap once, and takes a seat that left off the road", () => {
    const src = new NetInputSource(2);
    const w = new World(netOpts({ seed: 5, humans: [0, 1] }));
    const c = src.cursor();
    src.add({
      to: 3,
      ins: [{ seat: 1, tick: 1, tx: 120, steer: 0, bits: 32 | 2 | 1 }],
      left: [{ seat: 0, tick: 3 }],
    });
    src.feed(w, c);
    const inp = w.seat(1).input;
    expect([inp.targetX, inp.attack, inp.brake]).toEqual([1.2, true, true]);
    w.step();
    src.feed(w, c);
    expect([inp.targetX, inp.attack, inp.brake]).toEqual([1.2, false, true]);
    w.step();
    src.feed(w, c);
    expect(w.input.leave).toBe(true);
  });

  it('gives the live world and a picture world fed late the same race, tick for tick', () => {
    const batches = log(3, 300);
    const src = new NetInputSource(3);
    const opts = netOpts({ seed: 11, humans: [0, 1, 2] }, 1500);
    const live = new World(structuredClone(opts));
    const pic = new World(structuredClone(opts));
    const cl = src.cursor();
    const cp = src.cursor();
    const hashes = new Map<number, string>();
    for (let i = 0; i < batches.length; i++) {
      src.add(batches[i]);
      // a resync re-sending what came before changes nothing
      if (i % 50 === 7) src.add(batches[i - 1]);
      while (src.feed(live, cl)) {
        live.step();
        live.events.length = 0;
        hashes.set(live.tick, hashState(live));
      }
      // the picture runs a pulse and a bit behind, stepping in uneven bites
      const upto = Math.max(0, live.tick - 4 - (i % 3));
      while (pic.tick < upto && src.feed(pic, cp)) {
        pic.step();
        pic.events.length = 0;
        expect(hashState(pic)).toBe(hashes.get(pic.tick));
      }
      src.prune(Math.min(live.tick, pic.tick));
    }
    expect(live.tick).toBe(900);
    expect(pic.tick).toBeGreaterThan(890);
  });
});
