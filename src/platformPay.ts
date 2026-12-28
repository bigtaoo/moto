// S16 (§3.3.113): in-app purchases through the Bridge's payments module -- `purchase` and `restore` over
// `bridge.payments`, and what each product gives. A chunk of its own: nothing loads it unless
// src/platform.ts `payOn()` says this host sells anything (CrazyGames Basic has no SDK at all, and
// there the store's button is never drawn). Two products, both permanent, so neither is consumed and
// `getPurchases` lists them on every launch: `no_ads` (no interstitial between races; the rewarded ads
// the player asks for stay) and `starter_pack` (the Office Chair, cash and the pirate hat, once a save).
// Prices are only ever the catalog's: when it cannot be read the store says it is closed.
// T13 (§3.3.133): a third, the consumable `cash_pack_small` (src/paidGoods.ts `packCash`). It is paid once
// and then spent with `consumePurchase`; until it is, the platform lists it in `getPurchases` and will not
// sell another. `mon.packDue` marks one paid but not yet spent, so a launch that finds it listed spends it
// without paying twice, and one listed without the mark (bought, but the game never heard) is paid then.
// The catalog may price only some products: the store sells those, and with none it is not there at all.

import { payHost } from './platform';
import { errInfo } from './errInfo';
import * as funnel from './funnel';
import { storeSave, type Save } from './meta';
import { STARTER, keepPaid, packCash } from './paidGoods';

export type Product = 'no_ads' | 'starter_pack' | 'cash_pack_small';
export const PRODUCTS: readonly Product[] = ['no_ads', 'starter_pack', 'cash_pack_small'];
/** T13: the one consumable. */
export const PACK_ID = 'cash_pack_small';
/** The store's price list: the products the catalog prices, in `PRODUCTS` order. */
export type Prices = Partial<Record<Product, string>>;
/** How long to wait on the catalog or the purchase list before calling the store closed. */
const READ_MS = 8000;
/** T01: how long the platform's purchase window may stay without an answer before it counts as failed. A
 *  purchase that goes through after it is given back by `restore` on the next launch. */
export const PAY_MS = 180_000;
/** A faked run's catalog (dev builds and `?fakeads` on the mock platform), so the page can be played. */
const FAKE_PRICE: Record<Product, string> = { no_ads: '$2.99', starter_pack: '$4.99', cash_pack_small: '$0.99' };

/** Hears why a call gave nothing (§3.3.268): `late`, or `error` and what the platform said. */
type Miss = (why: 'late' | 'error', said?: unknown) => void;

/** `p`, or null after `ms` or on a rejection. */
function soft<T>(p: Promise<T>, ms = READ_MS, miss?: Miss): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let over = false; // its time was up: what comes after that is no second miss
  const late = new Promise<null>((ok) => {
    timer = setTimeout(() => {
      over = true;
      miss?.('late');
      ok(null);
    }, ms);
  });
  const read = Promise.resolve(p).then(
    (v) => v,
    (e: unknown) => {
      if (!over) miss?.('error', e);
      return null;
    },
  );
  return Promise.race([read, late]).finally(() => clearTimeout(timer));
}

/** What the platform said, as an event may carry it: an Error's words, or those of a plain object with a message. */
const words = (e: unknown): string =>
  errInfo(e && typeof e === 'object' && !(e instanceof Error) ? String((e as { message?: unknown }).message ?? '') : e)
    .msg;

/** §3.3.268: a call beside the purchase itself that gave nothing: three a session, or a dead store floods. */
let missed = 0;
const missing =
  (what: 'catalog' | 'purchases' | 'consume'): Miss =>
  (why, said) => {
    if (missed++ < 3)
      funnel.event('iap', {
        step: 'read_fail',
        what,
        why,
        ...(said !== undefined && { err: words(said) }),
      });
  };

const isProduct = (id: unknown): id is Product => PRODUCTS.includes(id as Product);
/** The product id a catalog or purchase entry names, whichever field this Bridge puts it in. */
const idOf = (x: unknown): unknown =>
  x && typeof x === 'object'
    ? ((x as Record<string, unknown>).id ?? (x as Record<string, unknown>).productId)
    : undefined;

/** Whether the save already has what `id` gives. The cash pack is never owned: it can be bought again. */
export function owns(save: Save, id: Product): boolean {
  if (id === PACK_ID) return false;
  return id === 'no_ads' ? save.mon.noAds === true : save.mon.starter === true;
}

/**
 * Give what `id` sells where this save lacks it. Returns whether anything was given. T01: the pack's cash
 * goes with the first grant only; its ride and hat come back whenever they are missing (src/paidGoods.ts).
 */
export function grant(save: Save, id: Product): boolean {
  if (id === PACK_ID) return payPack(save);
  if (id === 'no_ads') {
    if (owns(save, id)) return false;
    save.mon.noAds = true;
    return true;
  }
  const first = !owns(save, id);
  if (first) {
    save.mon.starter = true;
    save.cash += STARTER.cash;
  }
  return keepPaid(save) || first;
}

/**
 * T13: pay one cash pack and mark it paid-not-spent, unless one already is (then the platform's listing is
 * that same one, paid when it was bought). Whether it paid.
 */
function payPack(save: Save): boolean {
  if (save.mon.packDue === true) return false;
  save.cash += packCash(save);
  save.mon.packDue = true;
  return true;
}

/** T13: spend the paid cash pack on the platform; the mark goes once the platform says it is spent. */
async function spendPack(save: Save): Promise<boolean> {
  const pay = payHost().bridge?.payments;
  if (save.mon.packDue !== true || !pay?.consumePurchase) return false;
  const r = await soft(
    Promise.resolve().then(() => pay.consumePurchase?.(PACK_ID)),
    READ_MS,
    missing('consume'),
  );
  if (r === null) return false; // failed or no answer: still listed, spent on the next launch
  delete save.mon.packDue;
  storeSave(save);
  funnel.event('iap', { product: PACK_ID, step: 'consume' });
  return true;
}

/**
 * The store's price list: each product's price as the platform words it, for those the catalog prices.
 * Null: nothing to sell (no payments, the catalog unread, or no product in it with a price).
 */
export async function catalog(): Promise<Prices | null> {
  const { bridge, fake } = payHost();
  if (fake) return { ...FAKE_PRICE };
  const pay = bridge?.payments;
  if (!pay?.isSupported) return null;
  const list = await soft<unknown[]>(
    Promise.resolve().then(() => pay.getCatalog()),
    READ_MS,
    missing('catalog'),
  );
  if (!Array.isArray(list)) return null;
  const out: Partial<Record<Product, string>> = {};
  for (const x of list) {
    const id = idOf(x);
    const r = x as Record<string, unknown>;
    if (isProduct(id) && (r.price || r.priceValue))
      out[id] = String(r.price ?? `${r.priceValue} ${r.priceCurrencyCode ?? ''}`.trim());
  }
  // T13: in PRODUCTS order, whichever are priced; none and the store is not there (src/storeShelf.ts)
  const sold: Prices = {};
  for (const p of PRODUCTS) if (out[p]) sold[p] = out[p];
  return Object.keys(sold).length ? sold : null;
}

/**
 * Buy `id`: the platform's own purchase window, then the goods, saved. Resolves whether it went through;
 * a cancel, a failure or no store at all just resolves false and changes nothing.
 */
export async function purchase(save: Save, id: Product): Promise<boolean> {
  const { bridge, fake } = payHost();
  funnel.event('iap', { product: id, step: 'start' });
  let ok = fake;
  let miss: Record<string, string | number> = fake ? {} : { why: 'shut' }; // §3.3.268: why it did not go through
  const pay = bridge?.payments;
  if (!fake && pay?.isSupported) {
    // T13: a pack paid but not spent yet blocks buying another: settle it first (spent, or found already
    // spent), and if it still stands, do not open a purchase that would be paid and never given
    if (id === PACK_ID && save.mon.packDue === true) await restore(save);
    if (id === PACK_ID && save.mon.packDue === true) {
      funnel.event('iap', { product: id, step: 'fail', why: 'busy' });
      return false;
    }
    miss = { why: 'empty' }; // the window closed with nothing to show for it
    const asked = performance.now();
    // T01: a window that never answers is a failure, not a store stuck for the session
    const r = await soft(
      Promise.resolve().then(() => pay.purchase(id)),
      PAY_MS,
      (why, said) => {
        miss = { why, ...(why === 'error' && { err: words(said) }) };
      },
    );
    ok = r !== false && r !== null;
    miss.sec = Math.round((performance.now() - asked) / 1000);
  }
  funnel.event('iap', { product: id, step: ok ? 'done' : 'fail', ...(!ok && miss) });
  if (ok && grant(save, id)) {
    if (fake) delete save.mon.packDue; // the mock platform has nothing to spend
    storeSave(save);
  }
  if (ok && id === PACK_ID) await spendPack(save);
  return ok;
}

/**
 * Give back whatever the platform says this player has bought and the save does not show (another device,
 * a wiped save). On launch and from the store's button. Resolves what was given back; never rejects.
 * T13: a cash pack is never given back once spent -- the platform no longer lists it. One it still lists
 * was either paid and not spent (`mon.packDue`: spent now, not paid again) or bought and never heard of
 * (paid now, once, then spent). A mark with no listing was spent without the game hearing: dropped.
 */
export async function restore(save: Save): Promise<Product[]> {
  const { bridge, fake } = payHost();
  const pay = bridge?.payments;
  if (fake || !pay?.isSupported) return [];
  const list = await soft<unknown[]>(
    Promise.resolve().then(() => pay.getPurchases()),
    READ_MS,
    missing('purchases'),
  );
  if (!Array.isArray(list)) return [];
  const ids = list.map(idOf).filter(isProduct);
  const listed = ids.includes(PACK_ID);
  const back = [...new Set(ids)].filter((id) => grant(save, id));
  for (const id of back) funnel.event('iap', { product: id, step: 'restore' });
  const spent = !listed && save.mon.packDue === true;
  if (spent) delete save.mon.packDue;
  if (back.length || spent) storeSave(save);
  if (listed) await spendPack(save);
  return back;
}
