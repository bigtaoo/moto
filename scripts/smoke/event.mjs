// U03 (§3.3.151): an event run to its results -- the score on a white plate with its flag and unit, the way
// on and the way home on the first screen, the score's lines in a fold under it. An event is on three to five
// days a week (src/events.ts), always on the week's last day, so the page's clock is moved to that day when
// today has none.

import { CURRENT } from './shim.mjs';
import { ON_FIRST, SUBPAGE, TITLE } from './checks.mjs';
import { QUERY, toTitle } from './veteran.mjs';

const DAY = 86_400_000;

export async function event(b, c) {
  // the week's last day (src/events.ts: week w starts on day 7w - 3, its event ends on day 7w + 4)
  const today = Math.floor(Date.now() / DAY);
  const ahead = 7 * Math.floor((today + 3) / 7) + 3 - today;
  const { identifier } = await b.cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => { const n0 = Date.now; Date.now = () => n0() + ${ahead * DAY}; })();`,
  });
  try {
    if (!(await toTitle(b, c, 'event', CURRENT, QUERY))) return;
    if (!((await c.press('event', '#titleinfo .evgo')) && (await c.reach('event: its page', SUBPAGE)))) return;
    if (!(await c.press('event: ride', '.overlay.subpage .evride'))) return;
    if (!(await c.raceToResults('event'))) return;
    await c.fact(
      'event results: the score plate, its flag and its unit',
      `!!document.querySelector('#results .score .ic') && !!document.querySelector('#results .score small')`,
    );
    await c.fact('event results: plate and buttons on the first screen', ON_FIRST('.score', '.acts .home'));
    await c.fact(
      'event results: the score lines folded',
      `!!document.querySelector('#results details.more:not([open]) .rows')`,
    );
    if (await c.press('event results: home', '#results .home')) await c.reach('event: back on the title', TITLE);
  } finally {
    await b.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
}
