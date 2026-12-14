import { describe, expect, it, vi } from 'vitest';

// T13 (§3.3.133): the title's store icon waits for the launch's catalog read; only a change redraws.

describe('store shelf', () => {
  it('starts closed, opens when the catalog sells something, and redraws only on a change', async () => {
    vi.resetModules();
    const s = await import('./storeShelf');
    const redraw = vi.fn();
    s.onSelling(redraw);
    expect(s.selling()).toBe(false);
    s.setSelling(false); // empty catalog, failed read: nothing changes, nothing redraws
    expect(redraw).not.toHaveBeenCalled();
    s.setSelling(true);
    expect(s.selling()).toBe(true);
    expect(redraw).toHaveBeenCalledTimes(1);
    s.setSelling(true);
    expect(redraw).toHaveBeenCalledTimes(1);
  });

  it('§3.3.135: a failed launch read is tried again on the title, spaced out and a few times only', async () => {
    vi.resetModules();
    const s = await import('./storeShelf');
    const redraw = vi.fn();
    s.onSelling(redraw);
    const answers = [false, false, false, false, true];
    const read = vi.fn(async () => answers.shift() ?? false);
    await s.setReader(read, 0);
    expect(read).toHaveBeenCalledTimes(1);
    expect(s.recheck(s.GAP_MS - 1)).toBeUndefined(); // too soon
    for (let i = 1; i <= s.RETRIES; i++) await s.recheck(i * s.GAP_MS);
    expect(read).toHaveBeenCalledTimes(1 + s.RETRIES);
    expect(s.recheck(99 * s.GAP_MS)).toBeUndefined(); // the retries are spent
    expect(s.selling()).toBe(false);
    expect(redraw).not.toHaveBeenCalled();
  });

  it('§3.3.135: a retry that finds goods opens the store and stops reading', async () => {
    vi.resetModules();
    const s = await import('./storeShelf');
    const redraw = vi.fn();
    s.onSelling(redraw);
    const answers = [false, true];
    const read = vi.fn(async () => answers.shift() ?? false);
    await s.setReader(read, 0);
    await s.recheck(s.GAP_MS);
    expect(s.selling()).toBe(true);
    expect(redraw).toHaveBeenCalledTimes(1);
    expect(s.recheck(10 * s.GAP_MS)).toBeUndefined();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('§3.3.135: a read still on its way is not doubled, and a throw counts as nothing for sale', async () => {
    vi.resetModules();
    const s = await import('./storeShelf');
    let done = (_v: boolean): void => {};
    const read = vi.fn(() => new Promise<boolean>((r) => (done = r)));
    const first = s.setReader(read, 0);
    expect(s.recheck(s.GAP_MS)).toBeUndefined(); // the launch read has not answered
    done(false);
    await first;
    const boom = vi.fn(async (): Promise<boolean> => {
      throw new Error('host');
    });
    await s.setReader(boom, 0);
    expect(s.selling()).toBe(false);
  });
});
