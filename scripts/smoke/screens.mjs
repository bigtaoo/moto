// T03 (§3.3.119): the screens S11–S17 added (T11: and the progress track and the events page), from a save in today's format with all their fields in use --
// the profile, the streak's calendar, the week page and a race on its theme, the book's pages, the second
// page of the settings, the garage's looks and pit tabs, the licence office (G10), the free picker's ghost and its
// dare box; and the store, which is only on the card where the host sells something.

import { CURRENT } from './shim.mjs';
import { PAGE, SHOWN, SUBPAGE, TITLE } from './checks.mjs';
import { QUERY, toTitle } from './veteran.mjs';

/** In the page: `sel` is inside the open page over the card. */
const inPage = (sel) => `!!document.querySelector('.overlay.subpage:not(.morepage) ${sel}')`;
const GARAGE = `${SHOWN('#garage')} && !!document.querySelector('#garage .gback')`;

export async function screens(b, c) {
  if (!(await toTitle(b, c, 'screens', CURRENT))) return;
  // a page that opens but draws wrong fails its own checks and is still closed, so the next screen starts
  // from the card and one broken screen is one red block
  const opened = async (name, door) => (await c.press(name, door)) && (await c.reach(`${name}: opens`, SUBPAGE));
  await c.fact('screens: no store where nothing is sold', `!document.querySelector('.storego')`);
  // P08: nor the lobby's door, nor the starter pack's line
  if (await c.press('screens: More', '#titleinfo .morego')) {
    await c.reach('screens: the lobby', `!!document.querySelector('.morepage .dept')`);
    await c.beats(60);
    await c.fact('screens: no way to a store in it', `!document.querySelector('.shopgo, .shopline button')`);
    await c.closePage('screens: More');
  }

  // the profile and the streak's calendar
  if (await opened('profile', '#titleinfo .profgo')) {
    await c.reach('profile: its rows', inPage('.prof .tl'));
    await c.closePage('profile');
  }
  if (await opened('calendar', '#titleinfo .calgo')) {
    await c.reach('calendar: today marked', inPage('.cals .cal.now'));
    await c.closePage('calendar');
  }

  // the week page: its theme, its tasks and its prize
  if (await opened('week', '#titleinfo .wkgo')) {
    await c.reach('week: its banner', inPage('.wkban b'));
    await c.fact('week: the theme is named', `document.querySelector('.wkban b').textContent.trim().length > 0`);
    await c.fact(
      'week: its six tasks',
      `document.querySelectorAll('.overlay.subpage:not(.morepage) .dc.wk').length === 6`,
    );
    await c.fact('week: the prize', inPage('.wkprize'));
    await c.closePage('week');
  }

  // the book: a tab for each chapter, its page drawn, another tab turns to it
  if (await opened('book', '#titleinfo .achsgo')) {
    await c.reach('book: a page drawn', inPage('.book .pg *'));
    await c.fact(
      'book: chapter tabs',
      `document.querySelectorAll('.overlay.subpage:not(.morepage) .book .tabs button').length >= 2`,
    );
    const other = '.book .tabs button:not(.on)';
    if (await c.press('book: another chapter', other, PAGE))
      await c.reach(
        'book: chapter turned',
        `!!document.querySelector('.book .tabs button.on') && ${inPage('.book .pg *')}`,
      );
    await c.closePage('book');
  }

  // T11 (§3.3.134): the progress track (30 tiers drawn) and the events page (a banner, live or the next one),
  // both off the More page
  if (await opened('track', '#titleinfo .trkgo')) {
    await c.reach('track: its tiers', inPage('.trows .trow'));
    await c.fact(
      'track: thirty tiers',
      `document.querySelectorAll('.overlay.subpage:not(.morepage) .trow').length === 30`,
    );
    await c.closePage('track');
  }
  if (await opened('events', '#titleinfo .evgo')) {
    await c.reach('events: its banner', inPage('.evban b'));
    await c.fact('events: the calendar', inPage('.evcal .cds'));
    await c.closePage('events');
  }

  // the settings' second page, and back to the first
  if ((await c.press('settings', '#titleinfo .optsgo')) && (await c.reach('settings open', SHOWN('#paused')))) {
    if (
      (await c.press('settings: more', '#paused [data-a="more"]')) &&
      (await c.reach('settings: page 2', `!!document.querySelector('#paused [data-m]')`))
    ) {
      // §3.3.274: our own site has no platform button for it, so the game's own stays (where the browser allows)
      await c.fact(
        'settings: full screen offered on our own site',
        `!!document.querySelector('#paused [data-m="full"]') === !!(document.fullscreenEnabled && document.documentElement.requestFullscreen)`,
      );
      await c.press('settings: page 2 back', '#paused [data-a="back"]');
      await c.reach('settings: page 1 again', `!!document.querySelector('#paused [data-a="more"]')`);
    }
    await c.press('settings: close', '#paused [data-a=resume]');
    await c.reach('settings closed', `${TITLE} && !(${SHOWN('#paused')})`);
  }

  // the garage: the looks, the pit, and the licence office off its head
  if ((await c.press('garage', '#titleinfo .garagego')) && (await c.reach('garage open', GARAGE))) {
    if (await c.press('garage: looks', '#garage button.tab[data-tab=looks]'))
      await c.reach('garage: looks tab', `!!document.querySelector('#garage button.tab.on[data-tab=looks]')`);
    if (await c.press('garage: pit', '#garage button.tab[data-tab=pit]'))
      await c.reach(
        'garage: pit tab',
        `!!document.querySelector('#garage button.tab.on[data-tab=pit]') && !!document.querySelector('#garage .up.pit')`,
      );
    if (await c.press('garage: licence', '#garage .rbopen')) {
      const RB = '.overlay.subpage.licpage';
      // the first visit: the department's sign stands in front of its page
      if (await c.reach('licence: sign', `!!document.querySelector('.overlay.signpage .primary')`))
        await c.press('licence: past the sign', '.overlay.signpage .primary');
      if (await c.reach('licence: page', `!!document.querySelector('${RB} .lccard')`)) {
        await c.press('licence: back', `${RB} .back`);
        await c.reach('licence: closed', `!document.querySelector('${RB}') && ${GARAGE}`);
      }
    }
    await c.press('garage: back', '#garage .gback');
    await c.reach('garage: closed', TITLE);
  }

  // the free picker's ghost: the switch, and a code that is no code
  if ((await opened('ghost', '#titleinfo .freego')) && (await c.reach('ghost: box', inPage('.gbox .gon')))) {
    const was = await b.evaluate(`document.querySelector('.gbox .gon').classList.contains('off')`);
    await c.press('ghost: switch', '.gbox .gon', PAGE);
    await c.fact('ghost: switched', `document.querySelector('.gbox .gon').classList.contains('off') === ${!was}`);
    await c.press('ghost: switch back', '.gbox .gon', PAGE);
    await b.evaluate(`(() => { const f = document.querySelector('.overlay.subpage:not(.morepage) form.dare');
      f.querySelector('input').value = 'not-a-code'; f.requestSubmit(); })()`);
    await c.reach('dare: a bad code is told', `document.querySelector('.gbox .dmsg').textContent.trim().length > 0`);
  }
  if (await b.evaluate(SUBPAGE)) await c.closePage('ghost');

  // a race on the week's theme, from its page
  if (
    (await c.press('theme', '#titleinfo .wkgo')) &&
    (await c.reach('theme: page', SUBPAGE)) &&
    (await c.press('theme: ride', '.themego', PAGE)) &&
    (await c.raceToResults('theme'))
  )
    await c.resultsHome('theme');
}

/** The store, where the host sells something (`?fakeads`: the mock platform's catalog): its goods, one
 *  bought, and the card redrawn. */
export async function store(b, c) {
  if (!(await toTitle(b, c, 'store', CURRENT, `${QUERY}&fakeads`))) return;
  // T13: the bag waits for the launch's catalog read (src/storeShelf.ts)
  if (!(await c.reach('store: bag', `!!document.querySelector('.storego')`))) return;
  if (!(await c.press('store', '.storego'))) return;
  if (!(await c.reach('store: goods', inPage('.store .buy')))) return;
  await c.fact('store: restore', inPage('.store .restore'));
  await c.fact('store: cash pack', inPage('.store .buy[data-p="cash_pack_small"]'));
  await c.fact('store: cash shown', inPage('.store > .cashline b'));
  // §3.3.135: a pack shows what it added beside the cash
  if (await c.press('store: buy pack', '.store .buy[data-p="cash_pack_small"]', PAGE))
    await c.reach('store: pack paid', inPage('.store > .cashline .gain'));
  if (await c.press('store: buy', '.store .buy[data-p="no_ads"]', PAGE))
    await c.reach('store: bought', inPage('.store .item.got'));
  // what is owned goes below what can still be bought
  await c.fact(
    'store: owned last',
    `[...document.querySelectorAll('.subpage .store .item')].pop()?.classList.contains('got')`,
  );
  await c.closePage('store');
}
