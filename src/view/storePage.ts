// S16 (§3.3.113): the store, a page of its own off the bag in the title card's corner. Two things for sale
// (src/platformPay.ts): no ads between races, and the starter pack. Each says what it gives, its price
// as the platform's catalog words it, and Buy -- or Owned. A button at the foot gives back what was bought
// on another device. If the catalog cannot be read the page says the store is closed; nothing here ever
// stands between the player and the game, Back is always there.
// T13 (§3.3.133): a third thing, the cash pack, bought as often as the player likes (never "Owned"); and the page
// lists only what the catalog priced, in PRODUCTS order -- a product the platform does not sell is not shown.
// §3.3.135: the player's cash at the top, with what a buy just added beside it for a few seconds (a pack used to
// be a "ding" and an unchanged page); what is owned goes below what can still be bought; no ads is a screen
// struck through, not the pause bars it used to borrow.
// P07: a buy that gave nothing says so under the cash: whether it was charged, and whether it will still come.
// P08: three cash packs, one coin, two and three; and `via`, the way the player came in, on the `iap` steps.

import { openPage } from './subpage';
import { lookArt, lookName } from './lookArt';
import { rideThumb } from './thumbs';
import { rideName } from '../rideText';
import { t, money } from '../i18n';
import { tl, loadLate } from '../i18n/late';
import { paintOf } from '../shop';
import { catalog, purchase, restore, owns, PRODUCTS, type Product, type Prices, type Why } from '../platformPay';
import { STARTER, isPack, packCash, type Pack } from '../paidGoods';
import * as funnel from '../funnel';
import { cue } from '../cues';
import type { Save } from '../meta';
import { storeSeen, type Via } from './storeSeen';
import '../style.store.css';

/** No ads: a screen with a red stroke through it, drawn here so it stays out of the first screen's icon set. */
const NO_ADS_ART =
  '<svg class="noads" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" ' +
  'd="M2 4h20v14H2zM4.4 6.4h15.2v9.2H4.4zM9 19h6v2.4H9z"/><path d="M3.5 21L20.5 2.5" stroke="var(--red)" ' +
  'stroke-width="2.8" stroke-linecap="round"/></svg>';

/** The products to show: priced ones, in PRODUCTS order, with what this save already owns moved to the end. */
export function shelfOrder(save: Save, prices: Prices): Product[] {
  const sold = PRODUCTS.filter((id) => prices[id]);
  return [...sold.filter((id) => !owns(save, id)), ...sold.filter((id) => owns(save, id))];
}

/** The cash packs: what each is called, and the coins in its picture. */
const PACK: Record<Pack, { name: 'packName' | 'packMid' | 'packBig'; coins: number }> = {
  cash_pack_small: { name: 'packName', coins: 1 },
  cash_pack_medium: { name: 'packMid', coins: 2 },
  cash_pack_large: { name: 'packBig', coins: 3 },
};
const COIN = '<i class="ic coin">$</i>';

/** What is in the starter pack. */
const starterTip = (): string => `${rideName(STARTER.ride)} · ${money(STARTER.cash)} · ${lookName('hat', STARTER.hat)}`;

/** P08: what the lobby's line says of the starter pack (./lab/storeDoor.ts); null where the catalog has no price
 *  for it. */
export async function starterSays(): Promise<{ tip: string; price: string } | null> {
  const [c] = await Promise.all([catalog(), loadLate()]);
  return c?.starter_pack ? { tip: starterTip(), price: c.starter_pack } : null;
}

/** What each product is called, what it gives, and its picture. */
function itemHtml(save: Save, id: Product, price: string, busy: boolean): string {
  const got = owns(save, id);
  const pack = isPack(id) ? PACK[id] : null;
  const name = id === 'no_ads' ? tl('noAds') : pack ? tl(pack.name) : tl('starter');
  const tip =
    id === 'no_ads' ? tl('noAdsTip') : isPack(id) ? tl('packTip', { n: money(packCash(save, id)) }) : starterTip();
  const art =
    id === 'no_ads'
      ? `<span class="ic">${NO_ADS_ART}</span>`
      : pack
        ? `<span class="coins n${pack.coins}">${COIN.repeat(pack.coins)}</span>`
        : rideThumb(STARTER.ride, paintOf(save).ride) + lookArt({ k: 'hat', i: STARTER.hat });
  const btn = got
    ? `<button class="x2" disabled>${tl('owned')}</button>`
    : `<button class="x2 buy" data-p="${id}"${busy ? ' disabled' : ''}>${price}</button>`;
  return `<div class="item${got ? ' got' : ''}"><div class="art">${art}</div><div class="txt"><b>${name}</b><small>${tip}</small></div>${btn}</div>`;
}

/** P07: what is said when nothing was given. */
const SAYS = { no: 'payNo', busy: 'payBusy', held: 'payHeld' } as const;

/** Open the store over `app`; `changed` redraws the page under it once something was bought or given back. */
export function openStore(app: HTMLElement, save: Save, changed: () => void, via: Via = 'title'): void {
  // §3.3.264: who presses a way in has seen it; the lazy chunk that says so may still be on its way
  storeSeen(via);
  let prices: Prices | null | undefined; // undefined: the catalog is still on its way
  let busy = false;
  let page: { el: HTMLElement; close: () => void } | null = null;
  let gain = 0; // what the last buy or restore added to the player's cash, shown once beside it
  let why: Why | null = null; // why the last one gave nothing, said once
  const tell = (w: Why): void => {
    why = w;
  };
  const draw = (): void => {
    if (page && !page.el.isConnected) return; // closed while the platform was busy: leave it closed
    page?.close();
    const p = prices;
    const plus = gain > 0 ? ` <em class="gain">+${money(gain)}</em>` : '';
    gain = 0;
    const said = why ? `<p class="paynote" role="alert">${tl(SAYS[why])}</p>` : '';
    if (!busy) why = null;
    const wallet = `<div class="cashline">${t('cash')} <b>${money(save.cash)}</b>${plus}</div>${said}`;
    const body = p
      ? wallet +
        shelfOrder(save, p)
          .map((id) => itemHtml(save, id, p[id] ?? '', busy))
          .join('') +
        `<button class="restore"${busy ? ' disabled' : ''}>${tl('restore')}</button>`
      : `<p class="note">${prices === null ? tl('storeOff') : '…'}</p>`;
    page = openPage(app, t('store'), `<div class="store">${body}</div>`);
    page.el.querySelectorAll<HTMLButtonElement>('.buy').forEach((b) => {
      b.onclick = () => {
        busy = true;
        draw();
        const before = save.cash;
        void purchase(save, b.dataset.p as Product, tell, via).then((ok) => {
          busy = false;
          gain = save.cash - before;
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
        const before = save.cash;
        void restore(save, tell).then((back) => {
          busy = false;
          gain = save.cash - before;
          if (back.length) cue('coin'), changed();
          draw();
        });
      };
    page.el.querySelector<HTMLButtonElement>('.back')?.focus({ preventScroll: true });
  };
  void loadLate().then(draw);
  void catalog().then((c) => {
    prices = c;
    for (const id of PRODUCTS) if (c?.[id] && !owns(save, id)) funnel.event('iap', { product: id, step: 'offer', via });
    draw();
  });
}
