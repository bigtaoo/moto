import { afterEach, describe, expect, it, vi } from 'vitest';
import { load, onLazyFail } from './lazy';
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
