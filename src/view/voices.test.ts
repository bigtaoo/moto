// T08 (§3.3.124): the dummy's takes, sounds placed left and right, and the bed and music giving way.

import { describe, expect, it, vi } from 'vitest';
import { buffers, type Name } from './audioFiles';
import { effects, take } from './voices';

describe("the dummy's takes", () => {
  const names = ['vo_hit', 'vo_hit2', 'vo_hit3', 'vo_hit4'] as Name[];

  it('only picks a take that is decoded, and none before any is', () => {
    expect(take(names, undefined, () => false)).toBeUndefined();
    expect(take(names, undefined, (n) => n === 'vo_hit')).toBe('vo_hit');
    for (let i = 0; i < 50; i++)
      expect(['vo_hit', 'vo_hit3']).toContain(take(names, undefined, (n) => n === 'vo_hit' || n === 'vo_hit3'));
  });

  it('never says the same take twice in a row while there is another', () => {
    let last: Name | undefined;
    const seen = new Set<Name>();
    for (let i = 0; i < 200; i++) {
      const n = take(names, last, () => true);
      expect(n).not.toBe(last);
      seen.add(n!);
      last = n;
    }
    expect(seen.size).toBe(4);
    expect(take(names, 'vo_hit', (n) => n === 'vo_hit')).toBe('vo_hit'); // the only one there: again
  });
});

/** Enough of a context for one-shots: counts panners, and what each was set to. */
function fakeOut() {
  const pans: { value: number }[] = [];
  const node = () => ({ connect: (n: unknown) => n, disconnect: vi.fn(), gain: { value: 1 } });
  const ctx = {
    currentTime: 0,
    createGain: node,
    createStereoPanner: () => {
      const p = { ...node(), pan: { value: 0 } };
      pans.push(p.pan);
      return p;
    },
    createBufferSource: () => ({
      ...node(),
      buffer: null,
      playbackRate: { value: 1 },
      start: vi.fn(),
      stop: vi.fn(),
      onended: null,
    }),
  };
  const duck = vi.fn();
  return { out: { ctx: ctx as unknown as AudioContext, bus: node() as unknown as AudioNode, duck }, pans, duck };
}

describe('placing and making room', () => {
  for (const n of ['thunk_big', 'thunk1', 'crash', 'scrape', 'vo_crash'] as Name[])
    buffers.set(n, { duration: 0.4 } as AudioBuffer);

  it('places a sound off-centre on a panner of its own, and a centred one on none', () => {
    const f = fakeOut();
    const s = effects(() => f.out);
    s.scrape(false);
    (f.out.ctx as { currentTime: number }).currentTime = 1; // past the dedupe gap
    s.scrape(true, -0.6);
    expect(f.pans.map((p) => p.value)).toEqual([-0.6]);
  });

  it('ducks the bed and music for a crash, a big slap and the dummy, deepest for the crash; not for a small slap', () => {
    const f = fakeOut();
    const s = effects(() => f.out);
    s.thunk(false, 0.3);
    expect(f.duck).not.toHaveBeenCalled();
    s.crash(0.2);
    s.thunk(true);
    s.ouch('crash', 1, -0.2);
    const depths = f.duck.mock.calls.map((c) => c[0] as number);
    expect(depths).toHaveLength(3);
    expect(depths[0]).toBe(Math.max(...depths));
  });
});
