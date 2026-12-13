// T03 (§3.3.119): the local runs' stand-in ad (src/fakeAd.ts) had no test. It pauses the game, shows its
// screen, and after its countdown takes the screen down, lets the game go and pays the reward.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeAd } from './fakeAd';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('fakeAd', () => {
  it('pauses, shows the placement, then resumes and rewards', async () => {
    vi.useFakeTimers();
    const shown: { innerHTML: string; removed: boolean }[] = [];
    vi.stubGlobal('document', {
      createElement: () => {
        const el = { style: { cssText: '' }, innerHTML: '', removed: false, remove: () => (el.removed = true) };
        shown.push(el);
        return el;
      },
      body: { appendChild: () => undefined },
    });
    const pause = vi.fn();
    const ad = fakeAd('double_cash', pause);
    expect(pause).toHaveBeenCalledWith(true);
    expect(shown[0].innerHTML).toContain('double_cash');
    expect(shown[0].removed).toBe(false);
    vi.advanceTimersByTime(1200);
    await expect(ad).resolves.toBe(true);
    expect(shown[0].removed).toBe(true);
    expect(pause).toHaveBeenLastCalledWith(false);
  });
});
