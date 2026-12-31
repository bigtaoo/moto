// T03 (§3.3.119): the runs at the edges -- a new player's first title cards (six since T06), a phone held upright,
// and a chunk the network will not give.

import { CURRENT, VETERAN } from './shim.mjs';
import { BOOTED, MORE, ON_FIRST, PAGE, RACING, RESULTS, SHOWN, SUBPAGE, TITLE } from './checks.mjs';
import { QUERY, toTitle } from './veteran.mjs';
import { labLoad } from './labLoad.mjs';
import { looks } from './looks.mjs';
import { plates, UPRIGHT } from './plates.mjs';

/** The doors a system opens (T06, src/opens.ts), by class, on the card or on its More page. The rides are a
 *  tab in the garage and the looks and the pit are the garage's too, so they are not here. */
const SYS_DOORS = ['dailygo', 'shiftgo', 'launchgo', 'freego', 'wkgo', 'achsgo', 'trkgo', 'evgo'];
/** The race after which each first shows (OPEN_AT in src/opens.ts). */
const OPENS_AFTER = { dailygo: 1, shiftgo: 7, launchgo: 11, freego: 16, wkgo: 12, achsgo: 5, trkgo: 20, evgo: 22 };
/** The doors (their `…go` class) on the card, and on the More page while it is open. */
const ON_CARD = `[...document.querySelectorAll('#title button, #titleinfo button, #titleinfo [role=button]')]
  .map((e) => [...e.classList].find((k) => k.endsWith('go'))).filter(Boolean)`;
const IN_MORE = `[...document.querySelectorAll('.overlay.morepage .pbody button, .overlay.morepage [role=button]')]
  .map((e) => [...e.classList].find((k) => k.endsWith('go'))).filter(Boolean)`;
/** The lab's own chunks: its rules, words, pages and the crate's row. */
const LAB_FILES = /^(lab|box|mods|lobbyPage|[a-z]{2}\.lab)/;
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
  b.asked = [];
  if (!(await c.booted('new player'))) return;
  await coachUp(b, c);
  // §3.3.273: the lab opens with race 2. Race 1 fetches nothing of it (what a race fetches ahead it asks for at its
  // start; the lab's files come with race 1's results), and its card does not speak of it
  if (!(await c.reach('new player 1: well on the road', `${RACING} && __game.world.time > 8`, { n: 30, tries: 100 })))
    return;
  const early = b.asked.map((a) => a.name).filter((n) => LAB_FILES.test(n));
  c.mark('new player 1: nothing of the lab fetched yet', b.asked.length > 0 && !early.length, early.join(' '));
  if (!(await c.raceToResults('new player 1'))) return;
  await c.fact('new player 1: no crate on its card', `!document.querySelector('#results .labbox')`);
  await c.fact('new player 1: no Home on the first results', `!document.querySelector('#results .home')`);
  // S19 (§3.3.146): tomorrow's gift and the day's races on race 1's card, and with no input the next race
  // starts by itself once the total, the beats and the countdown are done (or the garage stop, first)
  await c.fact(
    'new player 1: the day on the card',
    `['.tmrgift', '.day3'].every((s) => [...document.querySelectorAll('#results ' + s)].some((e) => e.offsetParent))`,
  );
  // §3.3.212: race 1 opens something too, the day's challenges, and its card says so (in real time, like all the beats)
  await c.reach(
    'new player 1: the challenges open on its card',
    `(() => { const e = document.querySelector('#results .beat.on'); return !!e?.offsetParent && /Daily challenges/.test(e.textContent); })()`,
    { n: 4, tries: 200, real: 25 },
  );
  // a short landscape phone (the A16's Chrome leaves 748x241): U03, the place and its money on the left, the
  // route, the main button and one row of plates under it on the right -- the double, the garage, the gift
  // and the day's races -- all of it on the first screen, nothing to scroll
  await b.cdp('Emulation.setDeviceMetricsOverride', { width: 748, height: 241, deviceScaleFactor: 1, mobile: true });
  await c.fact(
    'new player 1: the card on a short landscape screen',
    `${ON_FIRST('.post', 'summary.earn', '.route', '.again', '.dayrow .garagego', '.dayrow .tmrgift', '.dayrow .day3')}
      && (() => { const r = (s) => document.querySelector('#results ' + s).getBoundingClientRect();
        const o = document.querySelector('#results'); return r('.dayrow .tmrgift').top >= r('.again').bottom && r('.post').right <= r('.again').left
          && o.scrollHeight <= o.clientHeight + 1; })()`,
  );
  await b.cdp('Emulation.setDeviceMetricsOverride', { width: b.w, height: b.h, deviceScaleFactor: 1, mobile: false });
  // U03: the countdown is a bar along the main button's foot
  await c.reach(
    'new player 1: the countdown',
    `(() => { const a = document.querySelector('#results .again.auto'); const n = a?.querySelector('.autonext');
    return !!n && n.getBoundingClientRect().bottom <= a.getBoundingClientRect().bottom && n.getBoundingClientRect().height <= 8; })()`,
    {
      // the beats run on real timers (src/view/resultBeat.ts), so this waits in real time too
      n: 4,
      tries: 600,
      real: 50,
    },
  );
  // §3.3.268: the countdown runs beside the beats now and keeps its last second until they are told: in real time
  await c.reach('new player 1: on by itself', `!(${RESULTS})`, { n: 30, tries: 600, real: 50 });
  console.log(
    `      the card went on to: ${await b.evaluate(`__game.state + (document.querySelector('#garage:not(.hidden)') ? ' (the garage stop)' : '')`)}`,
  );
  // the same save, a returning player's load: no bot, so the boot shows the card
  await b.open('lang=en', undefined);
  let had = [];
  const card = async (n, title) => {
    if (!(await c.reach(`new player ${n}: title`, title, { n: 4, tries: 400, real: 25 }))) return false;
    const on = await b.evaluate(ON_CARD);
    let more = [];
    if (on.includes('morego') && (await c.click('#titleinfo .morego')) && (await c.until(`!!(${MORE})`))) {
      await c.until(`(${IN_MORE}).includes('profgo')`, { tries: 60 }); // the departments first, the other tiles a task later
      more = await b.evaluate(IN_MORE);
      // U05: More is always on a veteran's card, so race 1's card (booted without the bot) opens it too
      await c.closePage(`new player ${n}: More`, title);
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
      (await firstCrate(b, c)) &&
      (await c.resultsHome('new player 2')) &&
      (await card(2, TITLE))
    )
  )
    return;
  for (let n = 3; n <= 6; n++) {
    if (
      !(
        (await c.press(`new player ${n}`, '#title button')) &&
        (n !== 3 || (await starCounts(b, c))) &&
        (await c.raceToResults(`new player ${n}`)) &&
        (await c.resultsHome(`new player ${n}`)) &&
        (await card(n, TITLE))
      )
    )
      return;
  }
}

/**
 * §3.3.273: race 2 brings the first crate, whose cards are always enough for the ride's second star, and the same
 * page fits it: four taps from the results to a tougher ride, and Next race is still the card's main button.
 */
async function firstCrate(b, c) {
  const name = 'new player 2: the crate';
  await c.armResults();
  const cash = () => b.evaluate('__game.save.cash');
  if (!(await c.reach(`${name} on the card`, `!!document.querySelector('#results .labbox.got button')?.offsetParent`)))
    return false;
  await c.fact(
    `${name}: the next race is still the main button`,
    `!!document.querySelector('#results .again.primary, #results button.again')`,
  );
  if (!(await c.press(`${name}: opened`, '#results .labbox.got button'))) return false;
  // the department's sign, the first time in
  if (!(await c.reach(`${name}: the sign`, `!!${PAGE}?.querySelector('.signgo')`))) return false;
  if (!(await c.press(`${name}: in`, '.signgo', PAGE))) return false;
  if (!(await c.reach(`${name}: three to pick from`, `document.querySelectorAll('.boxes [data-pick]').length === 3`)))
    return false;
  if (!(await c.press(`${name}: the cards`, '.boxes [data-pick="0"]'))) return false;
  if (!(await c.reach(`${name}: a star to fit`, `!!document.querySelector('.boxes .boxfit')?.offsetParent`)))
    return false;
  const was = await cash();
  if (!(await c.press(`${name}: fitted`, '.boxes .boxfit'))) return false;
  await c.reach(
    `${name}: star 2 is on`,
    `__game.save.lab.mods?.stars?.r0 === 2 && !document.querySelector('.boxes .boxfit')`,
  );
  c.mark(`${name}: for $250`, was - (await cash()) === 250, `$${was} before`);
  await c.press(`${name}: back`, '.back', PAGE);
  return c.reach(`${name}: closed`, `!(${PAGE})`);
}

/** And the next race is ridden with it. */
async function starCounts(b, c) {
  if (!(await c.reach('new player 3: on the road', BOOTED))) return false;
  const taken = await b.evaluate('__game.world.riders.find((r) => r.isPlayer)?.taken');
  c.mark('new player 3: the star takes the edge off a blow', taken < 1e6, `taken ${taken}`);
  return true;
}

/** §3.3.145: the start card, up with its widest line (Russian, src/i18n/ru.ts steerNowKeys), in the page as it is sized now: its box, the
 *  share of the height down to its bottom, and whether it covers the place or the pause button. */
const COACH = `(() => { const h = document.querySelector('#hud'), e = h && h.querySelector('.coach'); if (!e) return null;
  e.textContent = 'Нажми ← →, чтобы ехать!'; e.classList.add('on'); h.classList.add('coaching');
  const r = e.getBoundingClientRect(), hit = (s) => { const o = h.querySelector(s)?.getBoundingClientRect();
    return !!o && o.width > 0 && r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top; };
  return { low: r.bottom / innerHeight, wide: r.width / innerWidth, top: Math.round(r.top), place: hit('.place'), pause: hit('.pausebtn') }; })()`;
const COACH_OFF = `(() => { const h = document.querySelector('#hud'); h.classList.remove('coaching'); h.querySelector('.coach').classList.remove('on'); })()`;

/**
 * §3.3.145: the start card (a new player's "steer" card) hangs in the sky, not over the road: its bottom in
 * the top 30% of the screen on a desktop, a phone held sideways and a phone held upright, inside the width,
 * clear of the place and the pause button. The bot never brings it up itself, so it is put up by hand.
 */
async function coachUp(b, c) {
  const sizes = [
    ['desktop', 1280, 720, false],
    ['phone sideways', 844, 390, true],
    ['phone upright', 390, 844, true],
  ];
  for (const [name, w, h, mobile] of sizes) {
    await b.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
    await c.beats(40); // past the card's grow-in
    const r = await b.evaluate(COACH);
    const ok = !!r && r.low <= 0.3 && r.wide <= 0.95 && !r.place && !r.pause;
    c.mark(
      `start card in the sky (${name})`,
      ok,
      r
        ? `bottom at ${(r.low * 100).toFixed(0)}%, ${(r.wide * 100).toFixed(0)}% wide, top ${r.top}px${r.place ? ', over the place' : ''}${r.pause ? ', over pause' : ''}`
        : 'no card',
    );
  }
  await b.evaluate(COACH_OFF);
  // S20 (§3.3.147): on the A16's short landscape page (748x241) the race ribbon, back once the card is gone,
  // sat over the top half of GO. It is in the bar's row there now: its bottom above GO's top, GO at its peak
  await b.cdp('Emulation.setDeviceMetricsOverride', { width: 748, height: 241, deviceScaleFactor: 1, mobile: true });
  const go =
    await b.evaluate(`(() => { const l = document.querySelector('#hud .league'), bn = document.querySelector('#hud .banner');
    if (!l || !bn || !l.textContent) return null;
    const keep = [bn.textContent, bn.className, bn.style.cssText];
    bn.textContent = 'GO!'; bn.className = 'banner go start'; bn.style.opacity = '1';
    bn.style.transform = 'translate(-50%, -50%) scale(1.15)';
    const a = l.getBoundingClientRect(), g = bn.getBoundingClientRect();
    [bn.textContent, bn.className, bn.style.cssText] = keep;
    return { lb: Math.round(a.bottom), gt: Math.round(g.top) }; })()`);
  c.mark(
    'race ribbon clear of GO (748x241)',
    !!go && go.lb <= go.gt,
    go ? `ribbon bottom ${go.lb}px, GO top ${go.gt}px` : 'no ribbon',
  );
  // §3.3.279: on a phone held upright no plate lies on another, with the longest words the division plate has
  for (const [w, h] of UPRIGHT) {
    await b.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
    await c.beats(4);
    const r = await b.evaluate(`(${plates})('Cao thủ nghiệp dư · Cuộc đua 4/4', 'Tuần này: Bảo vệ càn quét')`);
    c.mark(
      `HUD plates apart (${w}x${h})`,
      r.n === 10 && !r.hits.length && r.gap >= 3 && r.low <= 0.3,
      `${r.n} plates, ${r.hits.join('; ') || 'none touch'}, money to division ${r.gap.toFixed(1)}px, ends at ${(r.low * 100).toFixed(1)}%`,
    );
  }
  await b.cdp('Emulation.setDeviceMetricsOverride', { width: b.w, height: b.h, deviceScaleFactor: 1, mobile: false });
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
  if (
    (await c.press('portrait: profile', '#titleinfo .profgo')) &&
    (await c.reach('portrait: profile page', SUBPAGE))
  ) {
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
 * is back the same taps open both. Then the crash lab's (./labLoad.mjs) and the looks (./looks.mjs).
 */
export async function blocked(b, c) {
  await pages(b, c);
  await labLoad(b, c);
  await looks(b, c);
}

async function pages(b, c) {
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
    await c.press('unblocked: book', '#titleinfo .achsgo');
    if (await c.startedOver('unblocked', SUBPAGE)) await c.press('started over: book', '#titleinfo .achsgo');
    if (await c.reach('unblocked: book opens', SUBPAGE)) await c.closePage('unblocked: book');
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
