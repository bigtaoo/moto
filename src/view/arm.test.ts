// §3.3.217: a page that comes up by itself at the end of a race does not take the tap or key the ride left behind.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ARM_MS, armer } from './arm';
import { yields } from './drawn';

const button = () => ({ disabled: false, isConnected: true, focus: vi.fn() });
type B = ReturnType<typeof button>;
const el = (b: B) => b as unknown as HTMLButtonElement;
/** How often `b` was given the focus, once the next frame is drawn (./drawn.ts). */
const focused = (b: B): number => {
  yields();
  return b.focus.mock.calls.length;
};

/** What the document listens with, and the element the focus is on. */
const heard = new Set<(e: unknown) => void>();
const back = { blur: vi.fn() };
vi.stubGlobal('document', {
  activeElement: back,
  addEventListener: (_: string, f: (e: unknown) => void, capture: boolean) => capture && heard.add(f),
  removeEventListener: (_: string, f: (e: unknown) => void) => heard.delete(f),
});
/** Whether a click on anything gets there. */
const lands = (): boolean => {
  const e = { preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };
  for (const f of heard) f(e);
  return !e.stopImmediatePropagation.mock.calls.length;
};
beforeEach(() => {
  vi.useFakeTimers();
  back.blur.mockClear();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

describe('a page over a race that is over (X03)', () => {
  it('hears no click for the first moment, main button or none, and Back has not the focus', () => {
    armer(true)(null);
    expect(back.blur).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(ARM_MS - 1);
    expect(lands()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(lands()).toBe(true);
  });

  it('is awake at once, and leaves the focus where it is, when the player opened it', () => {
    armer(false)(null);
    expect([lands(), back.blur.mock.calls.length]).toEqual([true, 0]);
  });
});

describe('the main button of a page over a race that is over', () => {
  it('is dead for the first moment, then alive and focused', () => {
    const b = button();
    armer(true)(el(b));
    vi.advanceTimersByTime(ARM_MS - 1);
    expect([b.disabled, focused(b)]).toEqual([true, 0]);
    vi.advanceTimersByTime(1);
    expect([b.disabled, focused(b)]).toEqual([false, 1]);
  });

  it('counts from when the page came up, not from each time it is drawn', () => {
    const arm = armer(true);
    const [a, b, c] = [button(), button(), button()];
    arm(el(a));
    vi.advanceTimersByTime(400);
    a.isConnected = false;
    arm(el(b));
    vi.advanceTimersByTime(200);
    expect([focused(a), b.disabled, focused(b)]).toEqual([0, false, 1]);
    arm(el(c));
    expect([c.disabled, focused(c)]).toEqual([false, 1]);
  });

  it('has the focus at once on a page the player opened', () => {
    const b = button();
    armer(false)(el(b));
    expect([b.disabled, focused(b)]).toEqual([false, 1]);
  });
});
