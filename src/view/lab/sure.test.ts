// §3.3.217: a tap that spends for good asks once more. Its button only; there is no DOM here.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadWords } from '../../i18n/lab';

const hears: Record<string, ((e: unknown) => void) | undefined> = {};
vi.stubGlobal('document', {
  addEventListener: (what: string, f: (e: unknown) => void) => (hears[what] = f),
  removeEventListener: (what: string) => (hears[what] = undefined),
});
const { sure, ASK_MS, SLIP_MS } = await import('./sure');
await loadWords('core');

const button = (html: string) => {
  const cls = new Set<string>();
  const b = {
    innerHTML: html,
    classList: {
      add: (c: string) => cls.add(c),
      remove: (c: string) => cls.delete(c),
      contains: (c: string) => cls.has(c),
    },
    contains: (x: unknown) => x === b,
  };
  return b as unknown as HTMLElement;
};
/** A click lands on `on`: the document hears of it first. */
const tap = (on: HTMLElement): void => hears.click?.({ target: on });
/** Whether a key pressed now would still click the button it is on. */
const clicks = (key: string, repeat: boolean): boolean => {
  const e = { key, repeat, preventDefault: vi.fn() };
  hears.keydown?.(e);
  return !e.preventDefault.mock.calls.length;
};

beforeEach(() => {
  vi.useFakeTimers();
  tap(button(''));
});
afterEach(() => void vi.useRealTimers());

describe('a button that spends for good', () => {
  it('asks at the first tap, with the price still there, and does it at the second', () => {
    const b = button('Reroll');
    expect(sure(b, '<b>$500</b>', 1000)).toBe(false);
    expect(b.innerHTML).toMatch(/sure.*<b>\$500<\/b>/i);
    expect(sure(b, '<b>$500</b>', 1000 + SLIP_MS)).toBe(true);
    expect([b.innerHTML, b.classList.contains('sure')]).toEqual(['Reroll', false]);
    // and asks again the next time
    expect(sure(b, '', 9000)).toBe(false);
  });

  it('takes two taps in one go for one', () => {
    const b = button('Reroll');
    sure(b, '', 1000);
    expect(sure(b, '', 1000 + SLIP_MS - 1)).toBe(false);
    expect(sure(b, '', 1000 + SLIP_MS)).toBe(true);
  });

  it('is what it was after a tap on anything else, and two never ask at once', () => {
    const [a, b] = [button('A'), button('B')];
    sure(a, '', 1000);
    tap(a); // its own second tap is no tap elsewhere
    expect(a.innerHTML).not.toBe('A');
    tap(b);
    expect(a.innerHTML).toBe('A');
    sure(a, '', 2000);
    sure(b, '', 3000);
    expect(a.innerHTML).toBe('A');
    expect(sure(a, '', 4000)).toBe(false);
  });

  it('is not talked round by an Enter held down (X03)', () => {
    const b = button('Reroll');
    expect(clicks('Enter', true)).toBe(true); // nothing asks: the key is the page's
    sure(b, '', 1000);
    expect([clicks('Enter', true), clicks(' ', true)]).toEqual([false, false]);
    // let go and pressed again, it is the second tap; an arrow held still scrolls
    expect([clicks('Enter', false), clicks('ArrowDown', true)]).toEqual([true, true]);
    expect(sure(b, '', 2000)).toBe(true);
    expect(clicks('Enter', true)).toBe(true);
  });

  it('stops asking when nobody answers, and the next to ask has its whole time (X03)', () => {
    const [a, b] = [button('A'), button('B')];
    sure(a, '', 1000);
    vi.advanceTimersByTime(ASK_MS - 1);
    expect(a.classList.contains('sure')).toBe(true);
    vi.advanceTimersByTime(1);
    expect([a.innerHTML, a.classList.contains('sure')]).toEqual(['A', false]);
    expect(sure(a, '', 9000)).toBe(false); // asks from the start again
    vi.advanceTimersByTime(ASK_MS / 2);
    sure(b, '', 11_000);
    vi.advanceTimersByTime(ASK_MS / 2);
    expect(b.classList.contains('sure')).toBe(true);
  });

  it('asks in the words of the page that has its own', () => {
    const b = button('Stop here');
    sure(b, '', 1000, 'Sure? The run ends');
    expect(b.innerHTML).toContain('Sure? The run ends');
  });
});
