// §3.3.217: a tap that spends for good asks once more. Its button only; there is no DOM here.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadWords } from '../../i18n/lab';

let click: ((e: unknown) => void) | null = null;
vi.stubGlobal('document', {
  addEventListener: (_: string, f: (e: unknown) => void) => (click = f),
  removeEventListener: () => (click = null),
});
const { sure, SLIP_MS } = await import('./sure');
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
const tap = (on: HTMLElement): void => click?.({ target: on });

beforeEach(() => tap(button('')));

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
});
