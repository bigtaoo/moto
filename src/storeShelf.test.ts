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
});
