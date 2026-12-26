// P05: the results card's way to the look ahead: from the session's third race on, whatever the races were.
import { describe, expect, it, vi } from 'vitest';
import { loadLate, tl } from '../i18n/late';
import type { DayOut } from '../tomorrow';

const events: [string, unknown][] = [];
vi.mock('../funnel', async (real) => ({
  ...(await real<typeof import('../funnel')>()),
  event: (n: string, p: unknown) => events.push([n, p]),
}));
const { addTomorrow, LOOK_FROM } = await import('./dayBits');
await loadLate();

/** A card that has `parts`, and what was put into each. */
function card(...parts: string[]) {
  const put: Record<string, string> = {};
  const btn = { onclick: null as (() => void) | null };
  const el = {
    querySelector: (s: string) =>
      parts.includes(s) ? { insertAdjacentHTML: (_: string, h: string) => (put[s] = h) } : null,
    querySelectorAll: () => (Object.keys(put).length ? [btn] : []),
  };
  return { el: el as unknown as HTMLElement, put, btn };
}
const race = (): DayOut => ({ n: 1, paid: false, cash: 0 }) as unknown as DayOut;

describe('the way to the look ahead', () => {
  it('is on the cards from the third race on, counts a card drawn again once, and is reported once', () => {
    const open = vi.fn();
    for (let i = 1; i < LOOK_FROM; i++) {
      const d = race();
      for (let again = 0; again < 3; again++) {
        const c = card('.acts');
        addTomorrow(c.el, d, open);
        expect(c.put).toEqual({});
      }
    }
    addTomorrow(card('.acts').el, undefined, open); // a card with no day on it is no race
    expect(events).toEqual([]);
    const third = race();
    const cup = card('.dayrow', '.side');
    addTomorrow(cup.el, third, open);
    expect(Object.keys(cup.put)).toEqual(['.dayrow', '.side']);
    expect(cup.put['.side']).toContain(tl('tmrLook'));
    cup.btn.onclick?.();
    expect(open).toHaveBeenCalledTimes(1);
    const side = card('.acts');
    addTomorrow(side.el, third, open);
    addTomorrow(card('.acts').el, race(), open);
    expect(Object.keys(side.put)).toEqual(['.acts']);
    expect(events).toEqual([['tmr_see', { n: LOOK_FROM }]]);
  });
});
