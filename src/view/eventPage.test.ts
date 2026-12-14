import { describe, expect, it } from 'vitest';
import { money } from '../i18n';
import { parseSave } from '../meta';
import { EV_FIRST, eventOf, settleEvent } from '../events';
import { dayMult } from '../rewards';
import * as L from '../sim/ladder';
import { weekOf } from '../weekly';
import { eventHtml } from './eventPage';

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
