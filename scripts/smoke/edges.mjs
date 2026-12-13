// T03 (§3.3.119): the runs at the edges -- a new player's first three title cards, a phone held upright,
// and a chunk the network will not give.

import { CURRENT, VETERAN } from './shim.mjs';
import { PAGE, SHOWN, SUBPAGE, TITLE } from './checks.mjs';
import { QUERY, toTitle } from './veteran.mjs';

/** The title card's doors (by their class), in a fixed order: what is on the card. */
const DOORS = [
  'launchgo',
  'shiftgo',
  'freego',
  'dailygo',
  'stopgo',
  'achsgo',
  'wkgo',
  'calgo',
  'garagego',
  'optsgo',
  'profgo',
];
const ON_CARD = `${JSON.stringify(DOORS)}.filter((d) => !!document.querySelector('#title .' + d + ', #titleinfo .' + d))`;
/** The title card without the bot (`__game` is not on the page then), once the game has drawn it: index.html
 *  has a card of its own from the first byte, its button disabled until the boot is done. */
const TITLE_DOM = `${SHOWN('#title')} && !!document.querySelector('#title button:not([disabled])') && !document.querySelector('.overlay.subpage')`;

/**
 * A new player: race 1 (the boot starts it, and its results have no Home yet), then the page again as a
 * returning player sees it; race 2 and its Home; race 3 from the card. What the card shows after each is
 * printed, and the doors that open by race count are checked: launch mode from race 2 (LAUNCH.unlock),
 * the shift and the free race from race 3 (CHASE.unlock).
 */
export async function fresh(b, c) {
  await b.open(QUERY, null);
  if (!((await c.booted('new player')) && (await c.raceToResults('new player 1')))) return;
  await c.fact('new player 1: no Home on the first results', `!document.querySelector('#results .home')`);
  // the same save, a returning player's load: no bot, so the boot shows the card
  await b.open('lang=en', undefined);
  const card = async (n, title) => {
    if (!(await c.reach(`new player ${n}: title`, title, { n: 4, tries: 400, real: 25 }))) return;
    const on = await b.evaluate(ON_CARD);
    console.log(`      after race ${n} the card shows: ${on.join(' ') || '(the race button only)'}`);
    c.mark(`new player ${n}: launch ${n >= 2 ? 'open' : 'shut'}`, on.includes('launchgo') === n >= 2);
    c.mark(
      `new player ${n}: shift and free race ${n >= 3 ? 'open' : 'shut'}`,
      on.includes('shiftgo') === n >= 3 && on.includes('freego') === n >= 3,
    );
  };
  await card(1, TITLE_DOM);
  await b.open(QUERY, undefined);
  if (
    !(
      (await c.booted('new player 2')) &&
      (await c.raceToResults('new player 2')) &&
      (await c.resultsHome('new player 2'))
    )
  )
    return;
  await card(2, TITLE);
  if (
    (await c.press('new player 3', '#title button')) &&
    (await c.raceToResults('new player 3')) &&
    (await c.resultsHome('new player 3'))
  )
    await card(3, TITLE);
}

/** In the page: `sel` is drawn whole inside the viewport. */
const inView = (sel) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false;
  const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; })()`;
const NO_SIDEWAYS = 'document.documentElement.scrollWidth <= innerWidth + 1';

/** A phone held upright (390 × 844): the results' main button, the card, a page, the garage and the
 *  settings, each with its way back on the screen and nothing wider than it. */
export async function portrait(b, c) {
  if (!(await toTitle(b, c, 'portrait', VETERAN, QUERY, { w: 390, h: 844, mobile: true }))) return;
  await c.fact('portrait: title fits across', NO_SIDEWAYS);
  await c.fact('portrait: race button on screen', inView('#title button'));
  await c.lit('portrait title');
  if ((await c.press('portrait: profile', '.profgo')) && (await c.reach('portrait: profile page', SUBPAGE))) {
    await c.fact('portrait: page back on screen', inView('.overlay.subpage .back'));
    await c.fact('portrait: page fits across', NO_SIDEWAYS);
    await c.closePage('portrait: profile');
  }
  if (await c.press('portrait: garage', '#titleinfo .garagego')) {
    if (await c.reach('portrait: garage open', `${SHOWN('#garage')} && !!document.querySelector('#garage .gback')`))
      await c.fact('portrait: garage back on screen', inView('#garage .gback'));
    await c.press('portrait: garage back', '#garage .gback');
    await c.reach('portrait: garage closed', TITLE);
  }
  if (
    (await c.press('portrait: settings', '#titleinfo .optsgo')) &&
    (await c.reach('portrait: settings open', SHOWN('#paused')))
  ) {
    await c.fact('portrait: settings close on screen', inView('#paused [data-a=resume]'));
    await c.press('portrait: settings close', '#paused [data-a=resume]');
    await c.reach('portrait: settings closed', `${TITLE} && !(${SHOWN('#paused')})`);
  }
}

/** What a blocked chunk leaves in the log: the browser's own line for the failed fetch, nothing else. */
const LOAD_ERR = (e) => /^log: Failed to load resource/.test(e) || /net::ERR_BLOCKED_BY_CLIENT/.test(e);
const NOTE = `!!document.querySelector('.loadnote.on')`;

/**
 * T02's lazy loader (src/lazy.ts) under a network that will not give two of its chunks, the book and the
 * menu: the tap says so on screen, the card stays where it was and throws nothing, and once the network
 * is back the same taps open both.
 */
export async function blocked(b, c) {
  const from = b.errors.length;
  await b.cdp('Network.setCacheDisabled', { cacheDisabled: true });
  await b.block(['*bookPage-*', '*/menu-*']);
  try {
    if (!(await toTitle(b, c, 'blocked', CURRENT))) return;
    await c.press('blocked: book', '#titleinfo .achsgo');
    await c.reach('blocked: book says so', NOTE);
    await c.reach('blocked: still on the card', `${TITLE} && !!document.querySelector('#titleinfo .achsgo')`);
    await c.press('blocked: settings', '#titleinfo .optsgo');
    await c.reach('blocked: settings say so', `${NOTE} && !(${SHOWN('#paused')})`);
    await b.block([]);
    await c.beats(400); // the note's own timer
    if ((await c.press('unblocked: book', '#titleinfo .achsgo')) && (await c.reach('unblocked: book opens', SUBPAGE))) {
      await c.press('unblocked: book back', '.back', PAGE);
      await c.reach('unblocked: back on the card', TITLE);
    }
    if (
      (await c.press('unblocked: settings', '#titleinfo .optsgo')) &&
      (await c.reach('unblocked: settings open', SHOWN('#paused')))
    ) {
      await c.press('unblocked: settings close', '#paused [data-a=resume]');
      await c.reach('unblocked: settings closed', `${TITLE} && !(${SHOWN('#paused')})`);
    }
  } finally {
    await b.block([]);
    await b.cdp('Network.setCacheDisabled', { cacheDisabled: false });
    // the fetches blocked on purpose are this run's to expect; anything else it logged stays an error
    b.forgive(from, LOAD_ERR);
    const chunks = b.refused.filter((u) => /\/(bookPage|menu)-[^/]*\.js$/.test(u));
    c.mark(
      'blocked: the network did refuse both chunks',
      chunks.some((u) => u.includes('/bookPage-')) && chunks.some((u) => u.includes('/menu-')),
      chunks.map((u) => u.split('/').pop()).join(' '),
    );
  }
}
