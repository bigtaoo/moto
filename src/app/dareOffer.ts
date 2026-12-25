// §3.3.177: a friend's challenge that came in with the game. The copied line ends in a link to the game's
// page with the code as its payload (src/challenge.ts); a player who follows it gets a card of their own
// (src/view/darePage.ts) whose one button starts the dared race: today's daily for a daily code, the same
// stage on the friend's road for a free one. Before, the code only waited in the box on the free race
// page, which a new player does not reach for six races.
//
// The card goes up once a page load, over the title card or a results card, when nothing else is open. A
// player who has never raced is sent straight into the first race by the boot, so for them it waits for
// that race's results. The dared race is not held behind the gates (the daily opens after 2 races, the
// free races after 6, a stage when the career gets there): the flow has none, only the pages that lead to
// them do, and those stay as closed as they were.
//
// The ghost's chunk is imported here, not fetched on the side: it is what puts a free dare on the friend's
// road and tells the results card whether the dare was beaten, and the race start only fetches it once the
// free races are open.

import './ghostRun';
import type { Director } from './director';
import { dareStage, ghostNews, payloadDare, type Dare } from '../challenge';
import { today } from '../daily';
import * as funnel from '../funnel';
import { loadLate } from '../i18n/late';
import { openDare } from '../view/darePage';

/** How often the card looks for its moment, ms; it goes up on the second look in a row that finds it. */
const LOOK_MS = 400;

/** True when the card may go up: the title card or a results card is showing and nothing stands over it. */
export function clear(d: Director): boolean {
  const { flow, parts } = d;
  const { app } = parts;
  // `cut`: a race is being built behind the cover (Director.cut), the card under it is on its way out
  if (flow.over !== null || app.classList.contains('cut')) return false;
  if (app.querySelector('.overlay:not(.hidden):not(#title):not(#results)')) return false;
  return flow.screen === 'title' || (flow.screen === 'results' && parts.hud.results.open);
}

/** Start the dared race (`dare` null: today's daily with nobody to beat), from the title card or the results. */
export function ride(d: Director, daily: boolean, dare: Dare | null): void {
  const { flow, save } = d;
  if (flow.screen === 'race') return;
  ghostNews.dare = dare;
  flow.home(); // from a free race's results the stage would otherwise ride along into the daily
  if (dare && !daily) flow.stake(save, { ...dareStage(dare), stake: 0 });
  else {
    flow.pick('daily');
    funnel.event('drace_start', { day: today() });
  }
  if (flow.screen === 'results') return d.nextRace('race_end');
  d.race.build(save);
  d.startRace();
}

/** Put the card up for `dare`. */
export function offer(d: Director, dare: Dare): void {
  const old = dare.daily && dare.seed !== today();
  funnel.event('dare_in', { daily: dare.daily, old });
  openDare(d.parts.app, dare, old, () => {
    funnel.event('dare_go', { daily: dare.daily, old });
    ride(d, dare.daily, old ? null : dare);
  });
}

/** The boot's call: if the game came with a dare, wait for the card's moment and put it up, once. */
export function watch(d: Director): void {
  const dare = payloadDare();
  if (!dare) return;
  // a new player's first race starts by itself: the title card they never saw is not the moment
  let first = d.save.races === 0;
  let seen = 0;
  void loadLate().then(() => {
    const t = setInterval(() => {
      if (d.flow.screen !== 'title') first = false;
      seen = first || !clear(d) ? 0 : seen + 1;
      if (seen < 2) return; // not on the frame a card lands: a welcome page gets to come first
      clearInterval(t);
      offer(d, dare);
    }, LOOK_MS);
  });
}
