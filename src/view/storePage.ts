// S16 (§3.3.113): the store, a page of its own off the bag in the title card's corner. Two things for sale
// (src/platformPay.ts): no ads between races, and the starter pack. Each says what it gives, its price
// as the platform's catalog words it, and Buy -- or Owned. A button at the foot gives back what was bought
// on another device. If the catalog cannot be read the page says the store is closed; nothing here ever
// stands between the player and the game, Back is always there.
// T13 (§3.3.133): a third thing, the cash pack, bought as often as the player likes (never "Owned"); and the page
// lists only what the catalog priced, in PRODUCTS order -- a product the platform does not sell is not shown.

import { openPage } from './subpage';
import { icon } from './icons';
import { lookArt, lookName } from './lookArt';
import { rideThumb } from './thumbs';
import { rideName } from './garage';
import { t, money } from '../i18n';
import { tl, loadLate } from '../i18n/late';
import { PAINTS } from '../shop';
import { catalog, purchase, restore, owns, PRODUCTS, PACK_ID, type Product, type Prices } from '../platformPay';
import { STARTER, packCash } from '../paidGoods';
import * as funnel from '../funnel';
import { cue } from '../cues';
import type { Save } from '../meta';
import '../style.store.css';

/** What each product is called, what it gives, and its picture. */
function itemHtml(save: Save, id: Product, price: string, busy: boolean): string {
  const got = owns(save, id);
  const pack = id === PACK_ID;
  const name = id === 'no_ads' ? tl('noAds') : pack ? tl('packName') : tl('starter');
  const tip =
    id === 'no_ads'
      ? tl('noAdsTip')
      : pack
        ? tl('packTip', { n: money(packCash(save)) })
        : `${rideName(STARTER.ride)} · ${money(STARTER.cash)} · ${lookName('hat', STARTER.hat)}`;
  const art =
    id === 'no_ads'
      ? `<span class="ic">${icon('pause')}</span>`
      : pack
        ? `<span class="ic coin">$</span>`
        : rideThumb(STARTER.ride, PAINTS[save.paint.cur].ride) + lookArt({ k: 'hat', i: STARTER.hat });
  const btn = got
    ? `<button class="x2" disabled>${tl('owned')}</button>`
    : `<button class="x2 buy" data-p="${id}"${busy ? ' disabled' : ''}>${price}</button>`;
  return `<div class="item${got ? ' got' : ''}"><div class="art">${art}</div><div class="txt"><b>${name}</b><small>${tip}</small></div>${btn}</div>`;
}

/** Open the store over `app`; `changed` redraws the title once something was bought or given back. */
export function openStore(app: HTMLElement, save: Save, changed: () => void): void {
  let prices: Prices | null | undefined; // undefined: the catalog is still on its way
  let busy = false;
  let page: { el: HTMLElement; close: () => void } | null = null;
  const draw = (): void => {
    if (page && !page.el.isConnected) return; // closed while the platform was busy: leave it closed
    page?.close();
    const p = prices;
    const body = p
      ? PRODUCTS.flatMap((id) => (p[id] ? [itemHtml(save, id, p[id], busy)] : [])).join('') +
        `<button class="restore"${busy ? ' disabled' : ''}>${tl('restore')}</button>`
      : `<p class="note">${prices === null ? tl('storeOff') : '…'}</p>`;
    page = openPage(app, t('store'), `<div class="store">${body}</div>`);
    page.el.querySelectorAll<HTMLButtonElement>('.buy').forEach((b) => {
      b.onclick = () => {
        busy = true;
        draw();
        void purchase(save, b.dataset.p as Product).then((ok) => {
          busy = false;
          if (ok) cue('coin'), changed();
          draw();
        });
      };
    });
    const rs = page.el.querySelector<HTMLButtonElement>('.restore');
    if (rs)
      rs.onclick = () => {
        busy = true;
        draw();
        void restore(save).then((back) => {
          busy = false;
          if (back.length) cue('coin'), changed();
          draw();
        });
      };
    page.el.querySelector<HTMLButtonElement>('.back')?.focus({ preventScroll: true });
  };
  void loadLate().then(draw);
  void catalog().then((c) => {
    prices = c;
    for (const id of PRODUCTS) if (c?.[id] && !owns(save, id)) funnel.event('iap', { product: id, step: 'offer' });
    draw();
  });
}
