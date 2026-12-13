// S16 (§3.3.113): in-app purchases through the Bridge's payments module -- `purchase` and `restore` over
// `bridge.payments`, and what each product gives. A chunk of its own: nothing loads it unless
// src/platform.ts `payOn()` says this host sells anything (CrazyGames Basic has no SDK at all, and
// there the store's button is never drawn). Two products, both permanent, so neither is consumed and
// `getPurchases` lists them on every launch: `no_ads` (no interstitial between races; the rewarded ads
// the player asks for stay) and `starter_pack` (the Office Chair, cash and the pirate hat, once a save).
// Prices are only ever the catalog's: when it cannot be read the store says it is closed.

import { payHost } from './platform';
import * as funnel from './funnel';
import { storeSave, type Save } from './meta';
import { STARTER, keepPaid } from './paidGoods';

export type Product = 'no_ads' | 'starter_pack';
export const PRODUCTS: readonly Product[] = ['no_ads', 'starter_pack'];
/** How long to wait on the catalog or the purchase list before calling the store closed. */
const READ_MS = 8000;
/** T01: how long the platform's purchase window may stay without an answer before it counts as failed. A
 *  purchase that goes through after it is given back by `restore` on the next launch. */
export const PAY_MS = 180_000;
/** A faked run's catalog (dev builds and `?fakeads` on the mock platform), so the page can be played. */
const FAKE_PRICE: Record<Product, string> = { no_ads: '$2.99', starter_pack: '$4.99' };

/** `p`, or null after `ms` or on a rejection. */
function soft<T>(p: Promise<T>, ms = READ_MS): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((ok) => {
    timer = setTimeout(() => ok(null), ms);
  });
  const read = Promise.resolve(p).then(
    (v) => v,
    () => null,
  );
  return Promise.race([read, late]).finally(() => clearTimeout(timer));
}

const isProduct = (id: unknown): id is Product => PRODUCTS.includes(id as Product);
/** The product id a catalog or purchase entry names, whichever field this Bridge puts it in. */
const idOf = (x: unknown): unknown =>
  x && typeof x === 'object'
    ? ((x as Record<string, unknown>).id ?? (x as Record<string, unknown>).productId)
    : undefined;

/** Whether the save already has what `id` gives. */
export function owns(save: Save, id: Product): boolean {
  return id === 'no_ads' ? save.mon.noAds === true : save.mon.starter === true;
}

/**
 * Give what `id` sells where this save lacks it. Returns whether anything was given. T01: the pack's cash
 * goes with the first grant only; its ride and hat come back whenever they are missing (src/paidGoods.ts).
 */
export function grant(save: Save, id: Product): boolean {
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

/** The store's price list: each product's price as the platform words it. Null: the store is closed. */
export async function catalog(): Promise<Record<Product, string> | null> {
  const { bridge, fake } = payHost();
  if (fake) return { ...FAKE_PRICE };
  const pay = bridge?.payments;
  if (!pay?.isSupported) return null;
  const list = await soft<unknown[]>(Promise.resolve().then(() => pay.getCatalog()));
  if (!Array.isArray(list)) return null;
  const out: Partial<Record<Product, string>> = {};
  for (const x of list) {
    const id = idOf(x);
    const r = x as Record<string, unknown>;
    if (isProduct(id) && (r.price || r.priceValue))
      out[id] = String(r.price ?? `${r.priceValue} ${r.priceCurrencyCode ?? ''}`.trim());
  }
  return PRODUCTS.every((p) => out[p]) ? (out as Record<Product, string>) : null;
}

/**
 * Buy `id`: the platform's own purchase window, then the goods, saved. Resolves whether it went through;
 * a cancel, a failure or no store at all just resolves false and changes nothing.
 */
export async function purchase(save: Save, id: Product): Promise<boolean> {
  const { bridge, fake } = payHost();
  funnel.event('iap', { product: id, step: 'start' });
  let ok = fake;
  const pay = bridge?.payments;
  if (!fake && pay?.isSupported) {
    try {
      // T01: a window that never answers is a failure, not a store stuck for the session
      const r = await soft(
        Promise.resolve().then(() => pay.purchase(id)),
        PAY_MS,
      );
      ok = r !== false && r !== null;
    } catch {
      ok = false;
    }
  }
  funnel.event('iap', { product: id, step: ok ? 'done' : 'fail' });
  if (ok && grant(save, id)) storeSave(save);
  return ok;
}

/**
 * Give back whatever the platform says this player has bought and the save does not show (another device,
 * a wiped save). On launch and from the store's button. Resolves what was given back; never rejects.
 */
export async function restore(save: Save): Promise<Product[]> {
  const { bridge, fake } = payHost();
  const pay = bridge?.payments;
  if (fake || !pay?.isSupported) return [];
  const list = await soft<unknown[]>(Promise.resolve().then(() => pay.getPurchases()));
  if (!Array.isArray(list)) return [];
  const back = list
    .map(idOf)
    .filter(isProduct)
    .filter((id) => grant(save, id));
  for (const id of back) funnel.event('iap', { product: id, step: 'restore' });
  if (back.length) storeSave(save);
  return back;
}
