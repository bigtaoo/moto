// S216: the crash lab under a network that refuses its rules, or never answers for them. Above class D such a race
// used to be ridden on a class-D road for class-D pay without a word, and the lobby stood shut for eleven seconds.
// Now the race waits at the title with a line that says why and a button that asks again, and the lobby opens without
// the numbers and takes them in when they come.

import { MORE, RACING, TITLE } from './checks.mjs';
import { VETERAN } from './shim.mjs';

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
const LOAD_ERR = (e) => /^log: Failed to load resource/.test(e) || /net::ERR_BLOCKED_BY_CLIENT/.test(e);

async function without(b, c, how, off, on) {
  const kind = `rules ${how}`;
  await b.cdp('Network.setCacheDisabled', { cacheDisabled: true });
  await off();
  // the bot starts its race at boot, as a tap on Race does
  await b.open('bot&lang=en&len=500', CLASS_C);
  await c.reach(`${kind}: told, with a way to ask again`, `${NOTE} && ${TITLE}`, { n: 2, tries: 900, real: 25 });
  await c.fact(`${kind}: no class-D race instead`, `__game.state === 'title'`);
  const t0 = Date.now();
  await c.press(`${kind}: More`, '#titleinfo .morego');
  const open = await c.until(`!!(${MORE}) && !!${MORE}.querySelector('.dept')`, { n: 1, tries: 1200, real: 10 });
  const ms = Date.now() - t0;
  c.mark(`${kind}: lobby inside ${LOBBY_MS} ms`, open && ms <= LOBBY_MS, `${ms} ms`);
  await c.fact(`${kind}: the line is off the lobby`, `!(${NOTE})`);
  await c.closePage(`${kind}: More`);
  await c.press(`${kind}: Race`, '#title button');
  await c.reach(`${kind}: Race says it again`, `${NOTE} && ${TITLE}`, { n: 2, tries: 900, real: 25 });
  await on();
  if (await c.press(`${kind}: try again`, '.loadnote.on button'))
    await c.reach(`${kind}: the class-C race`, `${RACING} && !!__game.world.build`, { n: 10, tries: 400, real: 25 });
  await c.fact(`${kind}: the line is gone`, `!(${NOTE})`);
}

/** A new player on the road: the lab opens at the fourth race, and nothing of it is fetched before the first is over
 *  and settled (56 kB in eighteen requests until §3.3.216). */
async function newcomer(b, c) {
  b.asked = [];
  await b.open('bot&lang=en&len=500', null);
  if (!(await c.reach('no lab for a new player: racing', RACING, { n: 4, tries: 400, real: 25 }))) return;
  await c.beats(60); // what the start fetches ahead, too
  await c.fact('no lab for a new player: the race is still on', RACING);
  const lab = b.asked.map((a) => a.name).filter((n) => /^(lab|\w+\.lab)/.test(n));
  c.mark('no lab for a new player: none of its chunks asked for', b.asked.length > 0 && !lab.length, lab.join(' '));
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
    const n = b.asked.length;
    await without(
      b,
      c,
      'stalled',
      () => {
        b.hold = RULES;
      },
      () => b.release(),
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
