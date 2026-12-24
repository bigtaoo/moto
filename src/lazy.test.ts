import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cold, load, onLazyFail } from './lazy';
import { LazySlot } from './lazySlot';
import { loadErrors } from './loadErrors';

const failing = () => vi.fn(() => Promise.reject(new Error('chunk')));

describe('load (T02)', () => {
  afterEach(() => onLazyFail(() => {}));

  it('hands the chunk over when it comes, without telling anyone', async () => {
    const told = vi.fn();
    onLazyFail(told);
    expect(await load('x', () => Promise.resolve(7))).toBe(7);
    expect(told).not.toHaveBeenCalled();
  });

  it('tries a failed chunk once more and takes the second answer', async () => {
    let n = 0;
    const imp = vi.fn(() => (n++ ? Promise.resolve('ok') : Promise.reject(new Error('net'))));
    expect(await load('x', imp)).toBe('ok');
    expect(imp).toHaveBeenCalledTimes(2);
  });

  it('after two failures counts it, tells it (loud by default) and resolves null, never rejecting', async () => {
    const told = vi.fn();
    onLazyFail(told);
    const before = loadErrors.n;
    const imp = failing();
    await expect(load('book', imp)).resolves.toBeNull();
    expect(imp).toHaveBeenCalledTimes(2);
    expect(loadErrors.n).toBe(before + 1);
    expect(told).toHaveBeenCalledWith('book', true, undefined);
    const retry = () => {};
    await load('podium', failing(), { loud: false, retry });
    expect(told).toHaveBeenLastCalledWith('podium', false, retry);
  });

  it('still resolves null when telling about it throws', async () => {
    onLazyFail(() => {
      throw new Error('no page');
    });
    await expect(load('x', failing())).resolves.toBeNull();
  });
});

// §3.3.216: a chunk nobody answers for, and one that is refused again and again
describe('load under a bad network (§3.3.216)', () => {
  const told = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    told.mockClear();
    onLazyFail(told);
    cold.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    onLazyFail(() => {});
  });
  const quiet = { loud: false };

  it('gives a stalled chunk eight seconds, and hands it over at the next ask once it has come', async () => {
    let here = (_: string) => {};
    const one = new Promise<string>((ok) => (here = ok)); // the browser shares one fetch among all who ask
    let got: string | null | undefined;
    void load('slow', () => one).then((m) => (got = m));
    await vi.advanceTimersByTimeAsync(7900);
    expect(got).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(got).toBeNull();
    expect(told).toHaveBeenCalledExactlyOnceWith('slow', true, undefined);
    here('late');
    await vi.advanceTimersByTimeAsync(0);
    expect(await load('slow', () => one, quiet)).toBe('late');
  });

  it('waits a moment before the second attempt', async () => {
    const imp = failing();
    void load('x', imp);
    await vi.advanceTimersByTimeAsync(100);
    expect(imp).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(imp).toHaveBeenCalledTimes(2);
  });

  it('sixty quiet asks in three seconds are four requests at most; the pauses grow, and one success ends them', async () => {
    const imp = failing();
    for (let i = 0; i < 60; i++) {
      void load('late.de', imp, quiet);
      await vi.advanceTimersByTimeAsync(50);
    }
    expect(imp.mock.calls.length).toBeLessThanOrEqual(4);
    await vi.advanceTimersByTimeAsync(60_000);
    imp.mockClear();
    void load('late.de', imp, quiet);
    await vi.advanceTimersByTimeAsync(600); // failed a third time: four seconds' rest
    await vi.advanceTimersByTimeAsync(3000);
    expect(await load('late.de', imp, quiet)).toBeNull();
    expect(imp).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1100);
    expect(await load('late.de', () => Promise.resolve('de'), quiet)).toBe('de');
    expect(cold.has('late.de')).toBe(false);
  });

  it('a tap is never put off by it', async () => {
    void load('book', failing(), quiet);
    await vi.advanceTimersByTimeAsync(600);
    expect(await load('book', () => Promise.resolve('book'))).toBe('book');
  });
});

describe('LazySlot (T02)', () => {
  it('makes the thing once and keeps it', async () => {
    const make = vi.fn(() => Promise.resolve({ id: 1 }));
    const s = new LazySlot('garage', make);
    const a = await s.get();
    expect(await s.get(false)).toBe(a);
    expect(s.value).toBe(a);
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('after a failure starts afresh on the next ask, quiet when asked quietly', async () => {
    const told = vi.fn();
    onLazyFail(told);
    let up = false;
    const make = vi.fn(() => (up ? Promise.resolve('garage') : Promise.reject(new Error('net'))));
    const s = new LazySlot('garage', make);
    expect(await s.get(false)).toBeNull(); // a race start's prefetch: reported, not shown
    expect(told).toHaveBeenCalledWith('garage', false, undefined);
    up = true;
    expect(await s.get()).toBe('garage'); // the next race start (or the garage button) tries again
    expect(make).toHaveBeenCalledTimes(3);
    onLazyFail(() => {});
  });
});
