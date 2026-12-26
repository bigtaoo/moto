// P08: the ways into the store, where the host sells something (`?fakeads`): the starter pack's line on the first
// visit to the open lab, the lobby's own door, and the bag beside a price the cash does not reach. Each opens the
// store, over the page it was asked from, and leaves that page as it was; buying a pack there pays the price.

import { CURRENT } from './shim.mjs';
import { MORE, PAGE, SHOWN, TITLE } from './checks.mjs';
import { QUERY, toTitle } from './veteran.mjs';

const OLD = JSON.parse(CURRENT);
/** Sixty races, no starter pack yet, and the lab's signs read: a tap on a department opens its page. */
const SAVE = JSON.stringify({ ...OLD, races: 60, mon: {}, lab: { lobby: { told: ['sponsor'], seen: ['sponsor'] } } });
const STORE = `!!document.querySelector('.overlay.subpage .store .buy')`;
const LINE = `${MORE}?.querySelector('.shopline button')`;
const BAG = `[...document.querySelectorAll('.sponsorpage .labshop')]`;
const TOP = `[...document.querySelectorAll('.overlay.subpage')].at(-1)`;

export async function shop(b, c) {
  if (!(await toTitle(b, c, 'shop', SAVE, `${QUERY}&fakeads`))) return;
  if (!(await c.reach('shop: bag', `!!document.querySelector('.storego')`))) return;
  const more = async (name) =>
    (await c.press(`${name}: More`, '#titleinfo .morego')) &&
    (await c.reach(`${name}: a store door in the lobby`, `!!${MORE}?.querySelector('.shopgo')`));
  const store = async (name, sel, within) => {
    if (!(await c.press(name, sel, within)) || !(await c.reach(`${name}: the store`, STORE))) return;
    await c.fact(
      `${name}: three sizes of cash`,
      `['small', 'medium', 'large'].every((s) => document.querySelector('.store .buy[data-p="cash_pack_' + s + '"]'))`,
    );
  };

  if (!(await more('shop'))) return;
  if (await c.reach("shop: the starter pack's line", `/\\$4\\.99/.test(${LINE}?.textContent)`)) {
    await store('shop: by the line', '.shopline button', MORE);
    await c.press('shop: back from it', '.back', PAGE);
    await c.reach('shop: the lobby is still there', `!(${PAGE}) && !!(${LINE})`);
  }
  await store('shop: by the door', '.shopgo', MORE);
  await c.closePage('shop: by the door', TITLE);
  if (!(await more('shop, again'))) return;
  await c.beats(60);
  await c.fact('shop, again: the line came once', `!(${LINE})`);

  // no cash: every contract's button is dead, and has the bag beside it
  await b.evaluate('void (__game.save.cash = 0)');
  if (!(await c.press('shop: sponsors', '[data-dept="sponsor"]', MORE))) return;
  if (!(await c.reach('shop: a bag beside a dead price', `${BAG}.length > 0`))) return;
  await c.fact(
    'shop: on no other button',
    `${BAG}.every((s) => !s.parentElement.closest('button') && s.parentElement.querySelector('button:disabled'))`,
  );
  await store('shop: by the bag', '.labshop', PAGE);
  if (await c.press('shop: buy the big one', '.store .buy[data-p="cash_pack_large"]', TOP))
    await c.reach('shop: paid', `__game.save.cash > 0 && !!${TOP}.querySelector('.store .gain')`);
  await c.press('shop: back to the sponsors', '.back', TOP);
  await c.reach(
    'shop: the price is reached, the bag gone',
    `!(${STORE}) && ${BAG}.length === 0 && ${SHOWN('.sponsorpage')}`,
  );
}
