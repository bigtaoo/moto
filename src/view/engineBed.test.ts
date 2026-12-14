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
  const panners: { pan: { value: number } }[] = [];
  const params: { setTargetAtTime: ReturnType<typeof vi.fn> }[] = [];
  const param = () => {
    const p = { value: 1, setTargetAtTime: vi.fn((v: number) => void (p.value = v)) };
    params.push(p);
    return p;
  };
  const node = () => ({
    connect: (n: unknown) => n,
    disconnect: vi.fn(),
    gain: param(),
    frequency: param(),
    pan: param(),
    type: '',
  });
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
    createStereoPanner: () => {
      const p = node();
      p.pan.value = 0;
      panners.push(p);
      return p;
    },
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
  /** AudioParam events scheduled so far, on every node. */
  const sent = () => params.reduce((n, p) => n + p.setTargetAtTime.mock.calls.length, 0);
  return { out, live, made, panners, sent };
}

const rival = (id: number, dz: number, ride = 0, pan = 0, close = 0): Heard => ({ id, dz, s: 0.8, ride, pan, close });
/** The playback rate the player's base engine was last sent. */
const rateOf = (f: ReturnType<typeof fakeOut>, k = 0) => f.made.filter((s) => s.loop)[k].playbackRate.value;

describe('the engine bed', () => {
  it('starts the engine and the wind, loops only the middle cycle, and lets everything go when the race stops', () => {
    const f = fakeOut();
    const bed = new EngineBed(() => f.out);
    bed.frame(1 / 60, true, 0.5, 15, 0, 4, []);
    expect(bed.loops).toBe(3); // the rocket's base and fire + wind
    const fire = f.made.find((s) => s.loopEnd > 0 && s.loopStart === 1.2);
    expect(fire?.loopEnd).toBeCloseTo(2.4);
    bed.frame(1 / 60, false, 0.5, 15, 0, 4, []);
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
    ready.add('eng_rocket');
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

  it('gives each ride its own engine, the rocket and the bathtub a second loop, and swaps on a new ride', () => {
    const f = fakeOut();
    const files: BedName[] = [];
    const bed = new EngineBed(() => ({ ...f.out, buf: (n: BedName) => (files.push(n), f.out.buf(n)) }));
    for (let r = 0; r < 6; r++) bed.frame(1 / 60, true, 0.5, 15, 0, r, []);
    for (const n of ['eng_scooter', 'eng_cart', 'eng_chair', 'eng_mobility', 'eng_rocket', 'eng_tub'] as const)
      expect(files).toContain(n);
    expect(bed.loops).toBe(3); // the bathtub's base and jet + wind
    bed.frame(1 / 60, true, 0.5, 15, 0, 3, []);
    expect(bed.loops).toBe(2);
    expect(f.live.size).toBe(2);
  });

  it('climbs through the gears: the pitch rises in a gear, drops at the change, and the throttle lifts', () => {
    const f = fakeOut();
    const bed = new EngineBed(() => f.out);
    const rates: number[] = [];
    // the office chair, four gears, from a standstill to the top in four seconds
    for (let i = 0; i <= 240; i++) {
      bed.frame(1 / 60, true, i / 240, (28 * i) / 240, 0, 2, []);
      rates.push(rateOf(f));
    }
    let drops = 0;
    for (let i = 1; i < rates.length; i++) if (rates[i] < rates[i - 1] - 0.02) drops++;
    expect(drops).toBe(3); // three changes up
    expect(rates[240]).toBeGreaterThan(rates[10]);
  });

  it('is louder pulling than cruising at the same speed, and quieter coasting', () => {
    const level = (from: number) => {
      const f = fakeOut();
      const gains: { value: number }[] = [];
      const bed = new EngineBed(() => ({
        ...f.out,
        ctx: {
          ...(f.out.ctx as unknown as Record<string, unknown>),
          createGain: () => {
            const g = (f.out.ctx as unknown as { createGain: () => { gain: { value: number } } }).createGain();
            gains.push(g.gain);
            return g;
          },
        } as unknown as AudioContext,
      }));
      // ride 3 (one gear, no shifts), easing from `from` to 0.6 over half a second
      for (let i = 0; i <= 30; i++) bed.frame(1 / 60, true, from + ((0.6 - from) * i) / 30, 15, 0, 3, []);
      return gains[1].value; // the mix's, then the engine's own
    };
    expect(level(0.2)).toBeGreaterThan(level(0.6));
    expect(level(0.6)).toBeGreaterThan(level(1));
  });

  it('places a rival left or right, and pitches it up coming closer and down going away', () => {
    const f = fakeOut();
    const bed = new EngineBed(() => f.out);
    for (let i = 0; i < 5; i++)
      bed.frame(1 / 60, true, 0.5, 15, 0, 0, [rival(1, 5, 1, -0.7, 8), rival(2, 6, 1, 0.6, -8)]);
    expect(f.panners).toHaveLength(2);
    expect(f.panners[0].pan.value).toBeCloseTo(-0.7);
    expect(f.panners[1].pan.value).toBeCloseTo(0.6);
    const loops = f.made.filter((s) => s.loop);
    // [player's cart, wind, rival 1, rival 2]: same ride and speed, rival 1 closing, rival 2 dropping back
    const [r1, r2] = [
      loops[2].playbackRate.value / (1 + 0.03 * ((1 % 3) - 1)),
      loops[3].playbackRate.value / (1 + 0.03 * ((2 % 3) - 1)),
    ];
    expect(r1).toBeGreaterThan(r2);
    expect(r1 / r2).toBeCloseTo(1.02 / 0.98, 2);
  });

  it('sends no AudioParam change at a steady speed once the loops are going', () => {
    const f = fakeOut();
    const bed = new EngineBed(() => f.out);
    const pack = [rival(1, 6, 2, -0.4, 1), rival(2, 9, 4, 0.5, -1)];
    bed.frame(1 / 60, true, 0.7, 20, 0, 4, pack);
    bed.frame(1 / 60, true, 0.7, 20, 0, 4, pack);
    const after = f.sent();
    for (let i = 0; i < 60; i++) bed.frame(1 / 60, true, 0.7, 20, 0, 4, pack);
    expect(f.sent()).toBe(after);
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
