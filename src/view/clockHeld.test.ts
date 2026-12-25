// X04: with no day left over the clock stays on the day it had seen (src/clock.ts), and everything that turns over
// at midnight looks stuck. The title, the day's page, the week's and the streak's calendar say why; the league's page
// is in lab/league.test.ts, the market's in lab/market.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { primeClock, resetClock } from '../clock';
import { loadLate, tl } from '../i18n/late';
import { parseSave } from '../meta';

// there is no storage here, and the note about that (X01) wants a page that can make elements
vi.mock('./saveMark', () => ({ saveMark: () => {} }));

const { dailyPage } = await import('./dailyPage');
const { calendarHtml, weekHtml } = await import('./weekPage');
const { drawTitle } = await import('./titleCard');
type On = Parameters<typeof drawTitle>[1];
await loadLate();

const DAY = 86_400_000;
const save = parseSave(JSON.stringify({ v: 7, races: 9, cash: 500 }));
const hold = (): void => primeClock(Math.floor(Date.now() / DAY) - 3, 0);

describe('with the clock held', () => {
  let best: { textContent: string };
  let title: boolean;
  const on = { app: {}, ach: [], onTitle: () => title } as unknown as On;
  beforeEach(() => {
    resetClock();
    title = true;
    best = { textContent: '' };
    const info = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
    vi.stubGlobal('document', {
      getElementById: (id: string) => (id === 'best' ? best : id === 'titleinfo' ? info : null),
      querySelector: () => null,
      querySelectorAll: () => [],
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    resetClock();
  });

  it('the day’s page says why the challenges are the ones of days ago, and nothing otherwise', () => {
    expect(dailyPage(save).body).not.toContain(tl('dayHeldWhy'));
    hold();
    expect(dailyPage(save).body).toContain(tl('dayHeldWhy'));
  });

  it('the calendar says it in the place of its tip', () => {
    expect(calendarHtml(save)).toContain(tl('calTip'));
    expect(calendarHtml(save)).not.toContain(tl('dayHeldWhy'));
    hold();
    expect(calendarHtml(save)).toContain(tl('dayHeldWhy'));
    expect(calendarHtml(save)).not.toContain(tl('calTip'));
  });

  it('the week’s page says it in the place of its tip, and counts down to no Monday gone by', () => {
    expect(weekHtml(save)).toContain(tl('wkTip'));
    expect(weekHtml(save)).toMatch(/<div class="cuphead">[^<]*<small>[^<]*\d/);
    expect(weekHtml(save)).not.toContain(tl('dayHeldWhy'));
    hold();
    expect(weekHtml(save)).toContain(tl('dayHeldWhy'));
    expect(weekHtml(save)).not.toContain(tl('wkTip'));
    expect(weekHtml(save)).not.toMatch(/<div class="cuphead">[^<]*<small>/);
  });

  it('the Race sign’s line on the title says what lets it go, and the race that is next once it has', async () => {
    drawTitle(save, on);
    const next = best.textContent;
    expect(next).not.toBe('');
    await vi.dynamicImportSettled();
    expect(best.textContent).toBe(next);
    hold();
    drawTitle(save, on);
    await vi.waitFor(() => expect(best.textContent).toBe(tl('dayHeld')), 5000);
    resetClock();
    drawTitle(save, on);
    await vi.dynamicImportSettled();
    expect(best.textContent).toBe(next);
  });

  it('writes nothing over a race that began before the words came', async () => {
    hold();
    drawTitle(save, on);
    title = false;
    best.textContent = '-';
    await vi.dynamicImportSettled();
    await new Promise((r) => setTimeout(r, 50));
    expect(best.textContent).toBe('-');
  });
});
