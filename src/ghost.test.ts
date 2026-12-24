// S15 (§3.3.112): a ghost kept and played back. The same record, unpacked and played by two separate
// launches (two fresh Playbacks, nothing shared), draws the same rider on every tick, and that rider is the
// one that rode the race; the packing refuses rows it could not give back exactly; the store keeps to its
// caps, the least recently raced going first, and drops ghosts from another sim version.

import { describe, expect, it } from 'vitest';
import { World } from './sim/world';
import { botInput } from './sim/bot';
import { Recorder, Playback, type InputRow } from './sim/replay';
import { SIM_VERSION, TICK_HZ } from './sim/config';
import { finTicks, packRows, toGhost, toReplay, unpackRows, type Ghost } from './ghostCode';
import { readGhost } from './ghostCheck';
import { CAP, GhostStore, evict, sameRoad, slotOf, trackOf, type Kv } from './ghostStore';
import { dareCode, readDare } from './challenge';
import type { WorldOpts } from './sim/types';

const OPTS: WorldOpts = { seed: 4242, div: 1, tier: 0, length: 900 };

/** A bot's race, its targetX on whole centimetres as src/app/race.ts feeds the world; and its rider, tick by tick. */
function ride(opts: WorldOpts) {
  const w = new World(structuredClone(opts));
  const rec = new Recorder(opts);
  const track: string[] = [];
  let fin = 0;
  while (!w.over && w.tick < 6000) {
    botInput(w);
    if (w.input.targetX !== null) w.input.targetX = Math.round(w.input.targetX * 100) / 100 + 0;
    rec.capture(w);
    w.step();
    for (const e of w.events) if (e.type === 'finish' && e.rider === 0) fin = Math.round(w.time * TICK_HZ);
    w.events.length = 0;
    track.push(pose(w));
  }
  return { rec: rec.finish(w), track, fin, end: finTicks(w) };
}

const pose = (w: World): string => {
  const r = w.player;
  return `${r.x},${r.z},${r.state},${r.bikeX},${r.bikeZ},${r.airT},${r.finished}`;
};

/** A launch: the stored text read back and played from nothing. */
function draw(stored: string): string[] {
  const g = readGhost(JSON.parse(stored));
  if (!g) throw new Error('unreadable');
  const pb = new Playback(toReplay(g));
  const out: string[] = [];
  while (!pb.done) {
    pb.step();
    pb.world.events.length = 0;
    out.push(pose(pb.world));
  }
  return out;
}

describe('ghost record', () => {
  const a = ride(OPTS);
  const g = toGhost(a.rec, 1234) as Ghost;
  const stored = JSON.stringify(g);

  it('packs the race small enough to keep', () => {
    expect(g).not.toBeNull();
    expect(stored.length).toBeLessThan(CAP.each);
    expect(unpackRows(g.d)).toEqual(a.rec.rows);
  });

  it('draws the very same trajectory in two launches, and it is the race that was ridden', () => {
    const one = draw(stored);
    const two = draw(stored);
    expect(one).toEqual(two);
    expect(one).toEqual(a.track);
  });

  it('scores a free race by the time its card shows: over the line, and the 1.6 s run-out after it', () => {
    expect(a.fin).toBeGreaterThan(0);
    expect(a.end).toBe(a.fin + Math.round(1.6 * TICK_HZ));
  });

  it('refuses rows it could not give back exactly', () => {
    const rows = a.rec.rows.map((r) => [...r] as InputRow);
    const i = rows.findIndex((r) => r[1] !== null);
    rows[i][1] = (rows[i][1] as number) + 0.001;
    expect(packRows(rows)).toBeNull();
    expect(packRows([[0, null, 2 as never, 0, 0]])).toBeNull();
    expect(
      packRows([
        [3, null, 0, 0, 0],
        [3, null, 1, 0, 0],
      ]),
    ).toBeNull();
  });

  it('reads no junk as a ghost', () => {
    expect(readGhost(null)).toBeNull();
    expect(readGhost('{"v":1}')).toBeNull();
    expect(readGhost({ ...g, d: 7 })).toBeNull();
  });
});

describe('ghost slots and roads', () => {
  it('keeps a slot per stage and theme, and one for the day', () => {
    expect(slotOf({ div: 2, tier: 1 }, false)).toBe('f2_1');
    expect(slotOf({ div: 2, tier: 1, mutator: 'ice' as never }, false)).toBe('f2_1_ice');
    expect(slotOf({ div: 2, tier: 1 }, true)).toBe('d');
    // G18a: a licence class's road has a slot of its own, whatever division's pace it is ridden at
    expect(slotOf({ div: 0, tier: 1, road: 5 }, false)).toBe('f5_1');
  });

  it('calls another seed, level or length another road', () => {
    expect(sameRoad(OPTS, { ...OPTS })).toBe(true);
    expect(sameRoad(OPTS, { ...OPTS, seed: 1 })).toBe(false);
    expect(sameRoad(OPTS, { ...OPTS, endless: 2 })).toBe(false);
    expect(sameRoad(OPTS, { ...OPTS, length: 1200 })).toBe(false);
    expect(sameRoad(OPTS, { ...OPTS, road: 5 })).toBe(false);
  });
});

describe('challenge codes', () => {
  it('reads back what it wrote, from inside a pasted line', () => {
    const d = { daily: false, seed: 98765, div: 3, tier: 1, val: 1820 };
    const c = dareCode(d);
    expect(readDare(c)).toEqual(d);
    expect(readDare(`Can you beat it? code ${c.toLowerCase()} go`)).toEqual(d);
    expect(readDare({ daily: true })).toBeNull();
    expect(readDare('F12-Z9-1')).toBeNull(); // no such stage
  });

  it('carries a licence class’s road, and no road past the last (G18a)', () => {
    for (const road of [5, 6, 7, 8, 9]) {
      const d = { daily: false, seed: 4242, div: trackOf({ div: 0, road }), tier: 2, val: 900 };
      expect(d.div).toBe(road);
      expect(readDare(dareCode(d))).toEqual(d);
    }
    expect(readDare(dareCode({ daily: false, seed: 4242, div: 10, tier: 2, val: 900 }))).toBeNull();
  });

  it('keeps and plays back a ghost of a licence class’s road (G18a)', () => {
    const opts: WorldOpts = { ...OPTS, div: 0, road: 5 };
    const { rec, fin } = ride(opts);
    const g = readGhost(JSON.parse(JSON.stringify(toGhost(rec, Math.round((fin / TICK_HZ) * 100)))));
    expect(g).not.toBeNull();
    expect(toReplay(g as Ghost).opts.road).toBe(5);
  });
});

/** A Kv over a map; `full` makes the next writes throw as a full store would. */
function memKv() {
  const m = new Map<string, string>();
  let full = 0;
  const kv: Kv = {
    get: async (k) => k.map((x) => m.get(x) ?? null),
    set: async (k, v) => {
      if (full > 0) {
        full--;
        throw new Error('STORAGE_QUOTA_EXCEEDED');
      }
      k.forEach((x, i) => m.set(x, v[i]));
    },
    del: async (k) => k.forEach((x) => m.delete(x)),
  };
  return { m, kv, fill: (n: number) => (full = n) };
}

const ghostOf = (s: number, pad = 0): Ghost => ({
  v: SIM_VERSION,
  o: { ...OPTS, seed: s },
  end: 10,
  h: '00000000',
  s,
  d: 'A'.repeat(pad),
});

describe('ghost store', () => {
  it('keeps to the count, the least recently raced going first', async () => {
    const { m, kv } = memKv();
    const st = new GhostStore(kv);
    for (let i = 0; i < CAP.n; i++) expect(await st.put(`f${i}_0`, ghostOf(i + 1))).toBe(true);
    st.take('f0_0'); // raced: now the newest
    expect(await st.put('d', ghostOf(99))).toBe(true);
    expect(st.peek('f1_0')).toBeNull();
    expect(st.peek('f0_0')).not.toBeNull();
    expect(st.size.n).toBe(CAP.n);
    expect(m.has('ghost_f1_0')).toBe(false);
    // a second launch reads the same ghosts back
    const again = new GhostStore(kv);
    await again.ready;
    expect(again.size.n).toBe(CAP.n);
    expect(again.peek('d')?.s).toBe(99);
  });

  it('keeps to the bytes, and keeps no ghost past its own cap', async () => {
    const { kv } = memKv();
    const st = new GhostStore(kv);
    expect(await st.put('big', ghostOf(1, CAP.each))).toBe(false);
    const each = Math.floor(CAP.bytes / 3);
    for (let i = 0; i < 4; i++) await st.put(`f${i}_0`, ghostOf(i + 1, Math.min(each, CAP.each - 200)));
    expect(st.size.bytes).toBeLessThanOrEqual(CAP.bytes);
  });

  it('makes room and tries again when the store is full', async () => {
    const { kv, fill } = memKv();
    const st = new GhostStore(kv);
    await st.put('a', ghostOf(1));
    await st.put('b', ghostOf(2));
    fill(1);
    expect(await st.put('c', ghostOf(3))).toBe(true);
    expect(st.peek('a')).toBeNull();
    fill(2);
    expect(await st.put('d', ghostOf(4))).toBe(false);
  });

  it('drops ghosts from another sim version and says so', async () => {
    const { m, kv } = memKv();
    m.set(
      'ghosts',
      JSON.stringify({
        n: 2,
        e: [
          { k: 'f0_0', u: 1, b: 10 },
          { k: 'f1_0', u: 2, b: 10 },
        ],
      }),
    );
    m.set('ghost_f0_0', JSON.stringify({ ...ghostOf(1), v: SIM_VERSION - 1 }));
    m.set('ghost_f1_0', JSON.stringify(ghostOf(2)));
    const st = new GhostStore(kv);
    await st.ready;
    expect(st.stale).toBe(true);
    expect(st.peek('f0_0')).toBeNull();
    expect(st.peek('f1_0')?.s).toBe(2);
    expect(m.has('ghost_f0_0')).toBe(false);
  });

  it('drops a ghost raced before the bends pushed (v52, 3.3.114) and says the track was redone', async () => {
    expect(SIM_VERSION).toBeGreaterThan(52);
    const { m, kv } = memKv();
    m.set('ghosts', JSON.stringify({ n: 1, e: [{ k: 'f0_0', u: 1, b: 10 }] }));
    m.set('ghost_f0_0', JSON.stringify({ ...ghostOf(1), v: 52 }));
    const st = new GhostStore(kv);
    await st.ready;
    expect(st.stale).toBe(true);
    expect(st.peek('f0_0')).toBeNull();
    expect(m.has('ghost_f0_0')).toBe(false);
  });

  it('evicts nothing under the caps, and never the one just kept', () => {
    expect(evict([{ k: 'a', u: 1, b: 10 }], 'a')).toEqual([]);
    const e = Array.from({ length: CAP.n + 2 }, (_, i) => ({
      k: `s${i}`,
      u: i,
      b: 10,
    }));
    expect(evict(e, 's0')).toEqual(['s1', 's2']);
  });
});
