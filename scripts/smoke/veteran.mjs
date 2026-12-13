// The smoke test's first run (S03's whole test until T03): a veteran's career race, its results, the garage
// off them, every door on the title card, the three side races and the garage stop before a race.

import { VETERAN } from './shim.mjs';
import { PAGE, RACING, RESULTS, SHOWN, SUBPAGE, TITLE } from './checks.mjs';

/** Every run loads the game with the bot riding (it is what puts `__game` on the page), in English, on a
 *  short road; the boot then starts a race at once, so each run begins with one. */
export const QUERY = 'bot&lang=en&len=500';

/** Load the game with `save`, ride the race the boot starts and come home to the title card. */
export async function toTitle(b, c, kind, save, query = QUERY, view) {
  await b.open(query, save, view);
  return (await c.booted(kind)) && (await c.raceToResults(kind)) && (await c.resultsHome(kind));
}

export async function veteran(b, c) {
  await b.open(QUERY, VETERAN);
  // the career race the bot starts at boot, its results, and the garage off them
  if ((await c.booted('career')) && (await c.raceToResults('career'))) {
    if (await c.press('results: garage', '#results .garagego')) {
      await c.reach('results: garage open', `${SHOWN('#garage')} && !!document.querySelector('#garage .gback')`);
      // S09: the show stand is up behind the card, and lit
      if (await c.reach('results: show stand', `!!document.querySelector('#garage.showcase')`))
        await c.lit('show stand');
      await c.press('results: garage back', '#garage .gback');
      await c.reach('results: back from the garage', RESULTS);
    }
    await c.resultsHome('career');
  }

  // every door on the title card, and back
  await c.lit('title');
  if (await c.press('title: garage', '#titleinfo .garagego')) {
    await c.reach('title: garage open', `${SHOWN('#garage')} && !!document.querySelector('#garage .gback')`);
    await c.press('title: garage back', '#garage .gback');
    await c.reach('title: back from the garage', TITLE);
  }
  if (await c.press('title: launch', '#titleinfo .launchgo')) {
    if (await c.reach('launch mode', `!!document.querySelector('.launch .lx')`)) {
      await c.beats(120);
      await c.lit('launch mode');
      await c.press('launch: exit', '.launch .lx');
      await c.reach('launch: back on the title', TITLE);
    }
  }
  await c.subpage('free picker', '.freego');
  await c.subpage('division picker', '.stopgo');
  await c.subpage('daily page', '.dailygo');
  await c.subpage('achievements', '.achsgo');
  if (await c.press('settings', '#titleinfo .optsgo')) {
    await c.reach('settings open', SHOWN('#paused'));
    await c.press('settings: back', '#paused [data-a=resume]');
    await c.reach('settings closed', `${TITLE} && !(${SHOWN('#paused')})`);
  }

  // the three side races, each to its results and home
  if ((await c.press('shift', '#titleinfo .shiftgo')) && (await c.raceToResults('shift'))) await c.resultsHome('shift');
  if (
    (await c.press('free race', '#titleinfo .freego')) &&
    (await c.reach('free: picker', SUBPAGE)) &&
    (await c.press('free: track', '.pick', PAGE)) &&
    (await c.raceToResults('free'))
  )
    await c.resultsHome('free');
  if (
    (await c.press('daily', '#titleinfo .dailygo')) &&
    (await c.reach('daily: page', SUBPAGE)) &&
    (await c.press('daily: race', '.dracego', PAGE)) &&
    (await c.raceToResults('daily'))
  )
    await c.resultsHome('daily');

  // a career race off the card, and "next race" on its results: the save is under-geared with cash to
  // spend, so the garage stop stands in front of the next race, and its foot button goes racing
  if (
    (await c.press('career again', '#title button')) &&
    (await c.raceToResults('career 2')) &&
    (await c.press('results: next race', '#results .again')) &&
    (await c.reach(
      'stop: garage',
      `${SHOWN('#garage')} && !!document.querySelector('#garage .gfirst, #garage .primary.gback')`,
    )) &&
    (await c.press('stop: go', '#garage .gfirst, #garage .primary.gback'))
  ) {
    await c.reach('stop: racing', RACING, { n: 30, tries: 100 });
  }
}
