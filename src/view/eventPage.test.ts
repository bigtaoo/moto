import { afterEach, describe, expect, it, vi } from 'vitest';
import { money } from '../i18n';
import { parseSave } from '../meta';
import { EV_FIRST, eventOf, liveEvent, settleEvent } from '../events';
import { setRemote } from '../remote';
import { parseRemote } from '../remoteLoad';
import { dayMult } from '../rewards';
import * as L from '../sim/ladder';
import { weekOf } from '../weekly';
import { eventHtml, openEvent } from './eventPage';
import { openPage } from './subpage';

vi.mock('./subpage', async (whole) => ({ ...(await whole<object>()), openPage: vi.fn() }));

// §3.3.136: the event page's first-run tip says what the first run pays. On the A16 a division-2 save read
// "$500" on the button and was paid $1,020: the payout takes the stage's prize multiplier, the tip did not.

const DAY = 86_400_000;

describe("the event page's first-run tip", () => {
  it('is the cash the first run pays, multiplier and all', () => {
    const s = parseSave(null);
    s.races = 40;
    s.div = 2;
    const e = eventOf(weekOf(20_801 * DAY));
    const now = e.from * DAY + 1000;
    const mult = dayMult(L.stage(s.div, s.tier, s.endless).prize);
    expect(mult).toBeGreaterThan(1); // else the test proves nothing
    const html = eventHtml(s, now);
    const paid = settleEvent(structuredClone(s), e.w, 0, now, mult).cash;
    expect(paid).not.toBe(EV_FIRST);
    expect(html).toContain(money(paid));
  });
});

describe('P13: an event page that is open when the switches come in', () => {
  const e = eventOf(weekOf(20_801 * DAY));
  const off = parseRemote({ events: { [new Date((7 * e.w - 3) * DAY).toISOString().slice(0, 10)]: false } });
  afterEach(() => {
    vi.useRealTimers();
    setRemote(null);
  });

  /** Open the page on the event's first day, then press its button at `at`: what it rode. */
  const press = (at: number): unknown[][] => {
    vi.useFakeTimers({ now: e.from * DAY + 1000 });
    const go = { onclick: null as (() => void) | null };
    const el = { classList: { add: () => {} }, querySelector: (q: string) => (q === '.evride' ? go : null) };
    vi.mocked(openPage).mockReturnValue({ el, close: () => {} } as unknown as ReturnType<typeof openPage>);
    const ride = vi.fn();
    const s = parseSave(null);
    s.races = 40;
    openEvent({} as HTMLElement, s, ride);
    setRemote(off);
    vi.setSystemTime(at);
    expect(liveEvent(at)).toBeNull();
    go.onclick?.();
    return ride.mock.calls;
  };

  it('still rides the event it shows, to the end of its days and no longer', () => {
    expect(press(e.to * DAY - 1000)).toHaveLength(1);
    expect(press(e.to * DAY + 1000)).toHaveLength(0);
  });
});
