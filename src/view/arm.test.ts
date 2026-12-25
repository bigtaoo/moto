// §3.3.217: a page that comes up by itself at the end of a race does not take the tap or key the ride left behind.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ARM_MS, armer } from './arm';

const button = () => ({ disabled: false, isConnected: true, focus: vi.fn() });
type B = ReturnType<typeof button>;
const el = (b: B) => b as unknown as HTMLButtonElement;

describe('the main button of a page over a race that is over', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('is dead for the first moment, then alive and focused', () => {
    const b = button();
    armer(true)(el(b));
    vi.advanceTimersByTime(ARM_MS - 1);
    expect([b.disabled, b.focus.mock.calls.length]).toEqual([true, 0]);
    vi.advanceTimersByTime(1);
    expect([b.disabled, b.focus.mock.calls.length]).toEqual([false, 1]);
  });

  it('counts from when the page came up, not from each time it is drawn', () => {
    const arm = armer(true);
    const [a, b, c] = [button(), button(), button()];
    arm(el(a));
    vi.advanceTimersByTime(400);
    a.isConnected = false;
    arm(el(b));
    vi.advanceTimersByTime(200);
    expect([a.focus.mock.calls.length, b.disabled, b.focus.mock.calls.length]).toEqual([0, false, 1]);
    arm(el(c));
    expect([c.disabled, c.focus.mock.calls.length]).toEqual([false, 1]);
  });

  it('has the focus at once on a page the player opened', () => {
    const b = button();
    armer(false)(el(b));
    expect([b.disabled, b.focus.mock.calls.length]).toEqual([false, 1]);
  });
});
