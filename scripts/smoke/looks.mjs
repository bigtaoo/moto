// §3.3.262: a network that refuses the looks (the `wardrobe` chunk: caps, back pieces, the book, the week's pay). They
// left the first screen, and the lobby, the garage, the crash lab's rules and the count at a race's end all stand on
// them. A class-D race still starts, bare-headed, and ends on its card; one above waits at the title with a way to ask
// again, as it does for the rules (./labLoad.mjs); a tap on More says so, and opens once the network is back.

import { MORE, RACING, RESULTS, SHOWN, TITLE } from './checks.mjs';
import { CURRENT } from './shim.mjs';
import { QUERY } from './veteran.mjs';

const NOTE = `(document.querySelector('.loadnote.on')?.textContent ?? '')`;
const LOOKS = /\/wardrobe-[^/]*\.js$/;
const LOAD_ERR = (e) => /^log: Failed to load resource/.test(e) || /net::ERR_BLOCKED_BY_CLIENT/.test(e);

export async function looks(b, c) {
  const from = b.errors.length;
  const had = b.refused.length;
  await b.cdp('Network.setCacheDisabled', { cacheDisabled: true });
  await b.block(['*/wardrobe-*']);
  try {
    // a new player: the first race waits for no look it cannot have, and pays
    await b.open('bot&lang=en&len=500', null);
    if (!(await c.reach('looks refused: a first race', RACING, { n: 4, tries: 400, real: 25 }))) return;
    if (!(await c.reach('looks refused: its card', RESULTS, { n: 120, tries: 200, real: 2 }))) return;
    await c.fact('looks refused: and its cash', `__game.save.cash > 0 && __game.save.races === 1`);
    // an old one, above class D: the title says why there is no race, and More says it did not open
    await b.open(QUERY, CURRENT);
    const told = `!!${NOTE} && !!document.querySelector('.loadnote.on button') && ${TITLE}`;
    if (!(await c.reach('looks refused: told, with a way to ask again', told, { n: 2, tries: 900, real: 25 }))) return;
    const said = JSON.stringify(await b.evaluate(NOTE));
    await c.press('looks refused: More', '#titleinfo .morego');
    const other = `!!${NOTE} && ${NOTE} !== ${said} && ${TITLE} && !(${MORE})`;
    await c.reach('looks refused: More says so', other, { n: 2, tries: 400, real: 25 });
    await b.block([]);
    if (await c.press('looks back: More', '#titleinfo .morego')) {
      if (await c.startedOver('looks back', MORE)) await c.press('looks back: More again', '#titleinfo .morego');
      if (await c.reach('looks back: More opens', MORE, { n: 2, tries: 400, real: 25 }))
        await c.closePage('looks back: More');
    }
    if (await c.press('looks back: garage', '#titleinfo .garagego'))
      await c.reach('looks back: garage opens', SHOWN('#garage'), { n: 2, tries: 400, real: 25 });
  } finally {
    await b.block([]);
    await b.cdp('Network.setCacheDisabled', { cacheDisabled: false });
    b.forgive(from, LOAD_ERR);
    c.mark(
      'looks refused: the network did refuse them',
      b.refused.slice(had).some((u) => LOOKS.test(u)),
    );
  }
}
