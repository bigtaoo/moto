import { describe, it, expect, vi } from 'vitest';
import type { BedOut } from './audio';
import type { BedName } from './audioFiles';
import { EngineBed, RIVAL_SLOTS, type Heard } from './engineBed';

vi.mock('./audio', () => ({ bed: () => null, duckMusic: vi.fn(), sfx: { tyre: vi.fn() } }));
const audio = await import('./audio');

/** Just enough of an AudioContext to count what the bed starts, stops and lets go. */
function fakeOut() {
  const live = new Set<FakeSrc>();
  const made: FakeSrc[] = [];
  const param = () => ({ value: 1, setTargetAtTime: vi.fn() });
  const node = () => ({ connect: (n: unknown) => n, disconnect: vi.fn(), gain: param(), frequency: param(), type: '' });
  class FakeSrc {
    buffer: { duration: number } | null = null;
    loop = false;
    loopStart = 0;
    loopEnd = 0;
    playbackRate = param();
    onended: (() => void) | null = null;
    disconnect = vi.fn();
    connect = (n: unknown) => n;
    start = vi.fn(() => live.add(this));
    stop = vi.fn(() => {
      live.delete(this);
      this.onended?.();
    });
  }
  const ctx = {
    currentTime: 0,
    createGain: node,
    createBiquadFilter: node,
    createBufferSource: () => {
      const s = new FakeSrc();
      made.push(s);
      return s;
    },
  };
  const out = {
    ctx: ctx as unknown as AudioContext,
    bus: node() as unknown as AudioNode,
    buf: (n: BedName) => ({ duration: n === 'wind' ? 9 : 3.6 }) as AudioBuffer,
  } satisfies BedOut;
  return { out, live, made };
}

const rival = (id: number, dz: number, ride = 0): Heard => ({ id, dz, s: 0.8, ride });

describe('the engine bed', () => {
  it('starts the engine and the wind, loops only the middle cycle, and lets everything go when the race stops', () => {
    const f = fakeOut();
    const bed = new EngineBed(() => f.out);
    bed.frame(1 / 60, true, 0.5, 15, 0, 0, []);
    expect(bed.loops).toBe(2); // engine + wind
    const eng = f.made.find((s) => s.loopEnd > 0 && s.loopStart === 0.45);
    expect(eng?.loopEnd).toBeCloseTo(0.9);
    bed.frame(1 / 60, false, 0.5, 15, 0, 0, []);
    expect(bed.loops).toBe(0);
    expect(f.live.size).toBe(0);
    expect(f.made.every((s) => s.disconnect.mock.calls.length > 0)).toBe(true);
  });

  it('cuts at once and keeps nothing running while audio is held, muted or the effects are off', () => {
    const f = fakeOut();
    let open = true;
    const bed = new EngineBed(() => (open ? f.out : null));
    bed.frame(1 / 60, true, 0.9, 25, 0, 4, [rival(1, 5, 5)]);
    expect(f.live.size).toBeGreaterThan(2);
    open = false; // a pause, a hidden page, the mute
    for (let i = 0; i < 30; i++) bed.frame(1 / 60, true, 0.9, 25, 0, 4, [rival(1, 5, 5)]);
    expect(f.live.size).toBe(0);
    open = true; // and back
    bed.frame(1 / 60, true, 0.9, 25, 0, 4, [rival(1, 5, 5)]);
    expect(bed.loops).toBe(4); // base + fire, wind, one rival
  });

  it('starts each loop on the first frame its file is decoded, when the race starts before the files are', () => {
    const f = fakeOut();
    const ready = new Set<BedName>();
    const real = f.out.buf;
    const bed = new EngineBed(() => ({ ...f.out, buf: (n: BedName) => (ready.has(n) ? real(n) : undefined) }));
    bed.frame(1 / 60, true, 0.5, 15, 0, 4, [rival(1, 5, 4)]);
    expect(bed.loops).toBe(0);
    ready.add('eng_base');
    bed.frame(1 / 60, true, 0.5, 15, 0, 4, [rival(1, 5, 4)]);
    expect(bed.loops).toBe(1); // the rocket's base; its fire, the wind and the rival's fire not yet
    ready.add('eng_fire').add('wind');
    bed.frame(1 / 60, true, 0.5, 15, 0, 4, [rival(1, 5, 4)]);
    bed.frame(1 / 60, true, 0.5, 15, 0, 4, [rival(1, 5, 4)]);
    expect(bed.loops).toBe(4);
    expect(f.live.size).toBe(4); // nothing started twice
  });

  it('hears at most two rivals, the nearest, and none out of range', () => {
    const f = fakeOut();
    const bed = new EngineBed(() => f.out);
    bed.frame(1 / 60, true, 0.5, 15, 0, 0, [rival(1, 30), rival(2, 3), rival(3, 12), rival(4, 8)]);
    expect(bed.loops).toBe(2 + RIVAL_SLOTS);
    bed.frame(1 / 60, true, 0.5, 15, 0, 0, [rival(1, 30)]);
    expect(bed.loops).toBe(3);
    bed.frame(1 / 60, true, 0.5, 15, 0, 0, []);
    expect(bed.loops).toBe(2);
    expect(f.live.size).toBe(2);
  });

  it('gives the mobility scooter, the rocket and the bathtub a second engine loop, and swaps on a new ride', () => {
    const f = fakeOut();
    const bed = new EngineBed(() => f.out);
    bed.frame(1 / 60, true, 0.5, 15, 0, 3, []);
    expect(bed.loops).toBe(3);
    bed.frame(1 / 60, true, 0.5, 15, 0, 0, []);
    expect(bed.loops).toBe(2);
    expect(f.live.size).toBe(2);
  });

  it('scatters more cart rattle the faster it goes, and none standing still', () => {
    const count = (s: number) => {
      const f = fakeOut();
      const bed = new EngineBed(() => f.out);
      for (let i = 0; i < 60; i++) bed.frame(1 / 60, true, s, s * 28, 0, 1, []);
      return f.made.filter((x) => !x.loop).length;
    };
    expect(count(0)).toBe(0);
    expect(count(0.3)).toBeLessThan(count(1));
    expect(count(1)).toBeGreaterThanOrEqual(15);
  });

  it('squeals the tyres once per hard turn at speed, and again only after easing off', () => {
    const tyre = vi.mocked(audio.sfx.tyre);
    tyre.mockClear();
    const f = fakeOut();
    const bed = new EngineBed(() => f.out);
    bed.frame(1 / 60, true, 0.2, 5, 0.9, 0, []); // too slow
    for (let i = 0; i < 10; i++) bed.frame(1 / 60, true, 0.8, 22, 0.7, 0, []);
    expect(tyre).toHaveBeenCalledTimes(1);
    bed.frame(1 / 60, true, 0.8, 22, 0.1, 0, []);
    bed.frame(1 / 60, true, 0.8, 22, 0.7, 0, []);
    expect(tyre).toHaveBeenCalledTimes(2);
  });

  it("plays every loop and grain on the bed's own output, never through the effects' budget", () => {
    // the mock above has no `play` or `admit`: a bed that routed a loop through the six-voice budget would
    // throw here, and the slaps and crashes would be fighting the engine for their places
    const tyre = vi.mocked(audio.sfx.tyre);
    tyre.mockClear();
    const f = fakeOut();
    const bed = new EngineBed(() => f.out);
    const pack = [rival(1, 3, 1), rival(2, 6, 4), rival(3, 9)];
    for (let i = 0; i < 120; i++) bed.frame(1 / 60, true, 1, 28, 0, 1, pack);
    expect(bed.loops).toBe(2 + RIVAL_SLOTS);
    expect(f.made.length).toBeGreaterThan(bed.loops + 20); // the loops, and the rattle as grains
    expect(tyre).not.toHaveBeenCalled(); // the one effect it may ask for, and only on a hard turn
  });

  it('dips the music with the engine and lifts it when the race stops', () => {
    const duck = vi.mocked(audio.duckMusic);
    duck.mockClear();
    const f = fakeOut();
    const bed = new EngineBed(() => f.out);
    bed.frame(1 / 60, true, 1, 28, 0, 0, []);
    bed.frame(1 / 60, true, 1, 28, 0, 0, []); // unchanged: not asked again
    expect(duck.mock.calls).toEqual([[1]]);
    bed.stop();
    expect(duck).toHaveBeenLastCalledWith(0);
  });
});
