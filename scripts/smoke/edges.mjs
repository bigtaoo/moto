// T03 (§3.3.119): the runs at the edges -- a new player's first title cards (six since T06), a phone held upright,
// and a chunk the network will not give.

import { CURRENT, VETERAN } from './shim.mjs';
import { MORE, PAGE, SHOWN, SUBPAGE, TITLE } from './checks.mjs';
import { QUERY, toTitle } from './veteran.mjs';

/** The doors a system opens (T06, src/opens.ts), by class, on the card or on its More page. The rides are a
 *  tab in the garage and the looks and the pit are the garage's too, so they are not here. */
const SYS_DOORS = ['dailygo', 'shiftgo', 'launchgo', 'freego', 'wkgo', 'achsgo', 'trkgo', 'evgo'];
/** The race after which each first shows (OPEN_AT in src/opens.ts). */
const OPENS_AFTER = { dailygo: 2, shiftgo: 4, launchgo: 5, freego: 6, wkgo: 7, achsgo: 10, trkgo: 11, evgo: 12 };
/** The doors (their `…go` class) on the card, and on the More page while it is open. */
const ON_CARD = `[...document.querySelectorAll('#title button, #titleinfo button, #titleinfo [role=button]')]
  .map((e) => [...e.classList].find((k) => k.endsWith('go'))).filter(Boolean)`;
const IN_MORE = `[...document.querySelectorAll('.overlay.morepage .pbody button, .overlay.morepage [role=button]')]
  .map((e) => [...e.classList].find((k) => k.endsWith('go'))).filter(Boolean)`;
/** The title card without the bot (`__game` is not on the page then), once the game has drawn it: index.html
 *  has a card of its own from the first byte, its button disabled until the boot is done. */
const TITLE_DOM = `${SHOWN('#title')} && !!document.querySelector('#title button:not([disabled])') && !document.querySelector('.overlay.subpage')`;

/**
 * A new player's first six races (T06, §3.3.123): race 1 (the boot starts it, and its results have no Home
 * yet), then the page again as a returning player sees it; race 2 and its Home; races 3 to 6 from the card.
 * After each, what the card and its More page show is printed, each system door shows from its own race
 * (OPENS_AFTER) and not before, and no race opens more than one.
 */
export async function fresh(b, c) {
  await b.open(QUERY, null);
  if (!((await c.booted('new player')) && (await c.raceToResults('new player 1')))) return;
  await c.fact('new player 1: no Home on the first results', `!document.querySelector('#results .home')`);
  // the same save, a returning player's load: no bot, so the boot shows the card
  await b.open('lang=en', undefined);
  let had = [];
  const card = async (n, title) => {
    if (!(await c.reach(`new player ${n}: title`, title, { n: 4, tries: 400, real: 25 }))) return false;
    const on = await b.evaluate(ON_CARD);
    let more = [];
    if (on.includes('morego') && (await c.click('#titleinfo .morego')) && (await c.until(`!!(${MORE})`))) {
      more = await b.evaluate(IN_MORE);
      await c.closePage(`new player ${n}: More`);
    }
    console.log(
      `      after race ${n} the card shows: ${on.join(' ')}${more.length ? `; More: ${more.join(' ')}` : ''}`,
    );
    const doors = SYS_DOORS.filter((d) => on.includes(d) || more.includes(d));
    const wrong = SYS_DOORS.filter((d) => doors.includes(d) !== n >= OPENS_AFTER[d]);
    c.mark(`new player ${n}: the doors open by race`, !wrong.length, wrong.join(' '));
    const added = doors.filter((d) => !had.includes(d));
    c.mark(`new player ${n}: at most one new door`, added.length <= 1, added.join(' '));
    c.mark(`new player ${n}: More only with something in it`, on.includes('morego') === more.length > 0);
    had = doors;
    return true;
  };
  if (!(await card(1, TITLE_DOM))) return;
  await b.open(QUERY, undefined);
  if (
    !(
      (await c.booted('new player 2')) &&
      (await c.raceToResults('new player 2')) &&
      (await c.resultsHome('new player 2')) &&
      (await card(2, TITLE))
    )
  )
    return;
  for (let n = 3; n <= 6; n++) {
    if (
      !(
        (await c.press(`new player ${n}`, '#title button')) &&
        (await c.raceToResults(`new player ${n}`)) &&
        (await c.resultsHome(`new player ${n}`)) &&
        (await card(n, TITLE))
      )
    )
      return;
  }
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
    // the book is on the More page (T06): the tap there says so, and More stays where it was
    await c.press('blocked: book', '#titleinfo .achsgo');
    await c.reach('blocked: book says so', NOTE);
    await c.reach('blocked: still on More', `!(${PAGE}) && !!(${MORE}) && !!${MORE}.querySelector('.achsgo')`);
    await c.closePage('blocked: More');
    await c.press('blocked: settings', '#titleinfo .optsgo');
    await c.reach('blocked: settings say so', `${NOTE} && !(${SHOWN('#paused')})`);
    await b.block([]);
    await c.beats(400); // the note's own timer
    if ((await c.press('unblocked: book', '#titleinfo .achsgo')) && (await c.reach('unblocked: book opens', SUBPAGE)))
      await c.closePage('unblocked: book');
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
