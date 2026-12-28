// S216: the crash lab under a network that refuses its rules, or never answers for them. Above class D such a race
// used to be ridden on a class-D road for class-D pay without a word, and the lobby stood shut for eleven seconds.
// Now the race waits at the title with a line that says why and a button that asks again, and the lobby opens without
// the numbers and takes them in when they come. X02: a new player's first race does without the lab altogether; "try
// again" on a stalled chunk is a second request; and a race of any kind that had to go without says so on its card.

import { sleep } from './browser.mjs';
import { MORE, PAGE, RACING, RESULTS, SUBPAGE, TITLE } from './checks.mjs';
import { VETERAN } from './shim.mjs';
import { toTitle } from './veteran.mjs';

/** Class C, past every department's door. */
const CLASS_C = JSON.stringify({
  ...JSON.parse(VETERAN),
  races: 80,
  played: 80,
  reborn: 1,
  lab: { licence: { earned: 1 } },
});
const RULES = /^labRules-/;
const NOTE = `!!document.querySelector('.loadnote.on button')`;
/** Real time a tap on More may take to open the lobby, ms. */
const LOBBY_MS = 2000;
/** In the page: a tap on More, and how long until the departments stand there; -1 if they never came, or there is no
 *  More to tap. Timed in the page and with no frame stepped (§3.3.264): the lobby needs none to open, and one frame of
 *  the scene under it, drawn without a graphics card, took CI a second, which was read as the lobby's. */
const OPENS = `new Promise((done) => {
  const more = document.querySelector('#titleinfo .morego');
  if (!more) return done(-1);
  const from = Date.now();
  const look = () => {
    if (!(${MORE})?.querySelector('.dept')) return;
    seen.disconnect();
    done(Date.now() - from);
  };
  const seen = new MutationObserver(look);
  seen.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => done(-1), 20000);
  more.click();
})`;
const LOAD_ERR = (e) => /^log: Failed to load resource/.test(e) || /net::ERR_BLOCKED_BY_CLIENT/.test(e);

/** `again`: what must hold once the note's button has been pressed; where nothing answers, before the network is back. */
export async function without(b, c, how, off, on, again) {
  const kind = `rules ${how}`;
  await b.cdp('Network.setCacheDisabled', { cacheDisabled: true });
  await off();
  // the bot starts its race at boot, as a tap on Race does
  await b.open('bot&lang=en&len=500', CLASS_C);
  await c.reach(`${kind}: told, with a way to ask again`, `${NOTE} && ${TITLE}`, { n: 2, tries: 900, real: 25 });
  await c.fact(`${kind}: no class-D race instead`, `__game.state === 'title'`);
  const ms = await b.evaluate(OPENS);
  c.mark(`${kind}: lobby inside ${LOBBY_MS} ms`, ms >= 0 && ms <= LOBBY_MS, `${ms} ms`);
  await c.fact(`${kind}: the line is off the lobby`, `!(${NOTE})`);
  await c.closePage(`${kind}: More`);
  await c.press(`${kind}: Race`, '#title button');
  await c.reach(`${kind}: Race says it again`, `${NOTE} && ${TITLE}`, { n: 2, tries: 900, real: 25 });
  const had = b.asked.filter((a) => RULES.test(a.name)).length;
  // §3.3.265: what was refused twice is asked for by a page that starts over, what hangs by a second request in this one
  const hangs = how === 'stalled';
  if (!hangs) await on();
  const pressed = hangs
    ? await c.press(`${kind}: try again`, '.loadnote.on button:not(.over)')
    : await c.startOver(kind);
  if (again) await again(had);
  if (hangs) await on();
  if (pressed)
    await c.reach(`${kind}: the class-C race`, `${RACING} && !!__game.world.build`, { n: 10, tries: 400, real: 25 });
  await c.fact(`${kind}: the line is gone`, `!(${NOTE})`);
}

/** The scripts of the lab, by their file's name. */
const LAB = /^(lab|\w+\.lab)/;
/** In the page: the moment the results card is up, the entry script is asked for once more, so that the server's list
 *  shows what had been asked for by then. Idle work that comes due while that one request is out waits for its answer,
 *  or the two would race to the server. */
const MARK_CARD = `(() => {
  const src = document.querySelector('script[type=module][src]').src;
  const card = document.querySelector('#results');
  const idle = window.requestIdleCallback?.bind(window); // WebKit has none, and the game a timer in its place
  let mark = null;
  if (idle) window.requestIdleCallback = (f, o) => idle((d) => (mark ? void mark.then(() => f(d)) : f(d)), o);
  const seen = new MutationObserver(() => {
    if (card.classList.contains('hidden')) return;
    seen.disconnect();
    mark = fetch(src + '?card', { cache: 'no-store' }).then((r) => r.arrayBuffer());
  });
  seen.observe(card, { attributes: true, attributeFilter: ['class'] });
})()`;

/** A new player's first race: nothing of the lab is asked for before its card is up (six chunks, 56.6 kB until X02),
 *  and then it is, for the crate the second race opens with. */
async function newcomer(b, c) {
  const kind = 'no lab for a new player';
  await b.cdp('Network.setCacheDisabled', { cacheDisabled: true });
  b.asked = [];
  await b.open('bot&lang=en&len=500', null);
  if (!(await c.reach(`${kind}: racing`, RACING, { n: 4, tries: 400, real: 25 }))) return;
  await b.evaluate(MARK_CARD);
  const names = () => b.asked.map((a) => a.name);
  if (!(await c.reach(`${kind}: its first card`, RESULTS, { n: 120, tries: 200, real: 2 }))) return;
  const mark = () => b.asked.findIndex((a) => a.mark === 'card');
  for (let i = 0; i < 100 && mark() < 0; i++) await sleep(20);
  const before = names().slice(0, Math.max(0, mark()));
  const lab = before.filter((n) => LAB.test(n));
  c.mark(`${kind}: none of its chunks asked for before the card`, mark() > 0 && !lab.length, lab.join(' '));
  await c.fact(`${kind}: and nothing said of it`, `!document.querySelector('#results .labbase') && !(${NOTE})`);
  for (let i = 0; i < 200 && !names().some((n) => RULES.test(n)); i++) {
    await sleep(25);
    await c.beats(4);
  }
  c.mark(
    `${kind}: fetched behind the card`,
    names().some((n) => RULES.test(n)),
  );
}

/** The day's race with the rules refused: it runs, for its base pay, and its card says so. */
async function daily(b, c) {
  const kind = 'rules refused: daily';
  await b.cdp('Network.setCacheDisabled', { cacheDisabled: true });
  await b.block(['*/labRules-*']);
  if (!(await toTitle(b, c, kind, VETERAN))) return;
  await c.press(`${kind}: door`, '#titleinfo .dailygo');
  if (!(await c.reach(`${kind}: page`, SUBPAGE))) return;
  await c.press(`${kind}: race`, '.dracego', PAGE);
  if (!(await c.reach(`${kind}: racing`, RACING, { n: 20, tries: 300 }))) return;
  if (!(await c.reach(`${kind}: results`, RESULTS, { n: 120, tries: 200, real: 2 }))) return;
  await c.reach(
    `${kind}: the card says it paid the base only`,
    `(() => { const e = document.querySelector('#results .labbase'); return !!e?.offsetParent && /\\w/.test(e.textContent); })()`,
    { n: 2, tries: 400, real: 25 },
  );
}

export async function labLoad(b, c) {
  const from = b.errors.length;
  try {
    await without(
      b,
      c,
      'refused',
      () => b.block(['*/labRules-*']),
      () => b.block([]),
    );
    c.mark(
      'rules refused: the network did refuse them',
      b.refused.some((u) => /\/labRules-[^/]*\.js$/.test(u)),
    );
    await daily(b, c);
    await b.block([]);
    const n = b.asked.length;
    const rules = () => b.asked.filter((a) => RULES.test(a.name)).length;
    await without(
      b,
      c,
      'stalled',
      () => {
        b.hold = RULES;
      },
      () => b.release(),
      async (had) => {
        for (let i = 0; i < 80 && rules() === had; i++) await sleep(25);
        c.mark('rules stalled: "try again" is a second request', rules() > had, `${had}, then ${rules()}`);
      },
    );
    c.mark(
      'rules stalled: they were asked for',
      b.asked.slice(n).some((a) => RULES.test(a.name)),
    );
    await newcomer(b, c);
  } finally {
    b.release();
    await b.block([]);
    await b.cdp('Network.setCacheDisabled', { cacheDisabled: false });
    b.forgive(from, LOAD_ERR);
  }
}
