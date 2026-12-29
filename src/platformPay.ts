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
// P07 (§3.3.235): a purchase is checked by our own server before its goods are given (src/payCheck.ts), a pack is
// paid once per order of the platform's, and spent only once that is written down (src/payBook.ts).
// P08 (§3.3.250): two more packs, `cash_pack_medium` and `cash_pack_large`, paid and spent as the small one is, each
// on its own: the platform sells and spends by product, so one that waits or is held back stops only itself. Until
// the console has them the catalog does not price them, and they are simply not on the shelf.

import { payHost } from './platform';
import { errInfo } from './errInfo';
import * as funnel from './funnel';
import { storeSave, type Save } from './meta';
import { PACK_IDS, STARTER, isPack, keepPaid, packCash, type Pack } from './paidGoods';
import { productOn } from './remote';
import { check, owe, recheck, refused, type Check } from './payCheck';
import { fromReceipt, inLine, isDue, isKnown, keysOf, payOnce, settled, sign } from './payBook';

export type Product = 'no_ads' | 'starter_pack' | Pack;
export const PRODUCTS: readonly Product[] = ['no_ads', 'starter_pack', ...PACK_IDS];
/** The store's price list: the products the catalog prices, in `PRODUCTS` order. */
export type Prices = Partial<Record<Product, string>>;
/** How long to wait on the catalog or the purchase list before calling the store closed. */
const READ_MS = 8000;
/** T01: how long the platform's purchase window may stay without an answer before it counts as failed. A
 *  purchase that goes through after it is given back by `restore` on the next launch. */
export const PAY_MS = 180_000;
/** A faked run's catalog (dev builds and `?fakeads` on the mock platform), so the page can be played. */
const FAKE_PRICE: Record<Product, string> = {
  no_ads: '$2.99',
  starter_pack: '$4.99',
  cash_pack_small: '$0.99',
  cash_pack_medium: '$2.99',
  cash_pack_large: '$7.99',
};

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

/** Whether the save already has what `id` gives. A cash pack is never owned: it can be bought again. */
export function owns(save: Save, id: Product): boolean {
  if (isPack(id)) return false;
  return id === 'no_ads' ? save.mon.noAds === true : save.mon.starter === true;
}

/**
 * Give what `id` sells where this save lacks it. Returns whether anything was given. T01: the pack's cash
 * goes with the first grant only; its ride and hat come back whenever they are missing (src/paidGoods.ts).
 */
export function grant(save: Save, id: Product, keys: string[] = []): boolean {
  // T13: `keys` is what the platform calls the purchase (src/payBook.ts)
  if (isPack(id)) return payOnce(save, id, keys, packCash(save, id));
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
 * T13: spend the paid packs `got`, all of them `id`, on the platform; the mark goes once the platform says they are spent. P07: not
 * before the receipt is written, or a save lost after this would leave nothing to pay the pack by.
 */
async function spendPacks(save: Save, id: Pack, got: unknown[]): Promise<void> {
  const pay = payHost().bridge?.payments;
  if (!got.length || !pay?.consumePurchase) return;
  if (!(await sign(save, got.map(keysOf)))) return;
  // without order numbers one at a time, as only one of them was paid
  const n = Math.max(1, got.filter((x) => keysOf(x).length).length);
  for (let i = 0; i < n; i++) {
    const r = await soft(
      Promise.resolve().then(() => pay.consumePurchase?.(id)),
      READ_MS,
      missing('consume'),
    );
    if (r === null) return; // failed or no answer: still listed, spent on the next launch
  }
  settled(save, id);
  storeSave(save);
  funnel.event('iap', { product: id, step: 'consume' });
}

/** P07: the packs the platform lists one of that the check refused. */
const packHeld = new Set<Pack>();

/** P07: a purchase or a purchase list that failed is looked into as soon as the network is back, once. */
let waiting = false;
function whenOnline(save: Save): void {
  if (waiting || typeof window.addEventListener !== 'function') return;
  waiting = true;
  const back = (): void => {
    waiting = false;
    void restore(save);
  };
  window.addEventListener('online', back, { once: true });
}

/** P07: `check` on an event, where there is a server to ask. */
const checked = (c: Check): { check?: Check } => (c === 'none' ? {} : { check: c });

/**
 * The store's price list: each product's price as the platform words it, for those the catalog prices.
 * Null: nothing to sell (no payments, the catalog unread, or no product in it with a price).
 */
export async function catalog(): Promise<Prices | null> {
  const { bridge, fake } = payHost();
  if (fake) return onSale(FAKE_PRICE);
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
  return onSale(out);
}

/** T13: in PRODUCTS order, whichever are priced; none and the store is not there (src/storeShelf.ts). P13: less those
 *  switched off (src/remote.ts). Only the shelf asks: what was bought is paid out and restored all the same. */
function onSale(priced: Prices): Prices | null {
  const sold: Prices = {};
  for (const p of PRODUCTS) if (priced[p] && productOn(p)) sold[p] = priced[p];
  return Object.keys(sold).length ? sold : null;
}

/**
 * P07: why nothing was given. `no`: not bought, as far as anyone could tell (a cancel, an error, no answer);
 * `busy`: the last pack is still being settled, no window was opened; `held`: bought, but the check says it does
 * not stand.
 */
export type Why = 'no' | 'busy' | 'held';

/** What a buy's events carry beside the step. */
type From = Record<string, string>;

/**
 * Buy `id`: the platform's own purchase window, then the goods, saved. Resolves whether it went through;
 * a cancel, a failure or no store at all just resolves false and changes nothing. `tell` hears why.
 * P08: `via`, the way into the store the player took, goes on its events.
 */
export function purchase(save: Save, id: Product, tell?: (why: Why) => void, via?: string): Promise<boolean> {
  const from: From = via ? { via } : {};
  funnel.event('iap', { product: id, step: 'start', ...from });
  return inLine(() => buy(save, id, tell, from));
}

async function buy(save: Save, id: Product, tell: ((why: Why) => void) | undefined, from: From): Promise<boolean> {
  const { bridge, fake } = payHost();
  const fail = (why: string, say: Why = 'no', more: Record<string, string | number> = {}): false => {
    funnel.event('iap', { product: id, step: 'fail', why, ...more, ...from });
    tell?.(say);
    return false;
  };
  if (fake) {
    funnel.event('iap', { product: id, step: 'done', ...from });
    if (grant(save, id)) {
      if (isPack(id)) settled(save, id); // the mock platform has nothing to spend
      storeSave(save);
    }
    return true;
  }
  const pay = bridge?.payments;
  if (!pay?.isSupported) return fail('shut');
  // T13: a pack paid but not spent yet blocks buying another: settle it first (spent, or found already
  // spent), and if it still stands, do not open a purchase that would be paid and never given
  // P07: nor one while the same pack stands refused: the platform spends by product, and could spend the wrong one
  if (isPack(id)) {
    if (packHeld.has(id) || isDue(save, id)) await giveBack(save);
    if (packHeld.has(id)) return fail('held', 'held');
    if (isDue(save, id)) return fail('busy', 'busy');
  }
  let why = 'empty'; // §3.3.268: the window closed with nothing to show for it
  let err: Record<string, string> = {};
  const asked = performance.now();
  // T01: a window that never answers is a failure, not a store stuck for the session
  const got = await soft(
    Promise.resolve().then(() => pay.purchase(id)),
    PAY_MS,
    (w, said) => {
      why = w;
      if (w === 'error') err = { err: words(said) };
    },
  );
  if (got === false || got === null) {
    whenOnline(save); // it may have been paid all the same: the purchase list will say
    return fail(why, 'no', {
      ...err,
      sec: Math.round((performance.now() - asked) / 1000),
    });
  }
  const c = owns(save, id) ? 'none' : await check(save, id, got);
  if (refused(c)) {
    if (isPack(id)) packHeld.add(id);
    return fail(c, 'held');
  }
  funnel.event('iap', { product: id, step: 'done', ...checked(c), ...from });
  if (grant(save, id, keysOf(got))) {
    owe(save, id, got, c);
    storeSave(save);
  }
  if (isPack(id)) await spendPacks(save, id, [got]);
  return true;
}

/**
 * Give back whatever the platform says this player has bought and the save does not show (another device,
 * a wiped save). On launch and from the store's button. Resolves what was given back; never rejects.
 * T13: a cash pack is never given back once spent -- the platform no longer lists it. One it still lists
 * was either paid and not spent (spent now, not paid again) or bought and never heard of
 * (paid now, once, then spent). A mark with no listing was spent without the game hearing: dropped.
 * P07: and one the receipt has but the save does not is paid from it. What was given unchecked is asked about
 * again behind this.
 */
export function restore(save: Save, tell?: (why: Why) => void): Promise<Product[]> {
  const back = inLine(() => giveBack(save, tell));
  void inLine(async () => {
    const told = (product: string, c: Check): void => funnel.event('iap', { product, step: 'recheck', check: c });
    if (await recheck(save, told)) storeSave(save);
  });
  return back;
}

async function giveBack(save: Save, tell?: (why: Why) => void): Promise<Product[]> {
  const { bridge, fake } = payHost();
  const pay = bridge?.payments;
  if (fake || !pay?.isSupported) return [];
  const list = await soft<unknown[]>(
    Promise.resolve().then(() => pay.getPurchases()),
    READ_MS,
    missing('purchases'),
  );
  if (!Array.isArray(list)) {
    whenOnline(save);
    return [];
  }
  const was = JSON.stringify(save.mon);
  const back: Product[] = [];
  const gave = (id: Product, more: { check?: Check; from?: string }): void => {
    if (!back.includes(id)) back.push(id);
    funnel.event('iap', { product: id, step: 'restore', ...more });
  };
  for (const id of new Set(await fromReceipt(save))) gave(id, { from: 'receipt' });
  const packs = new Map<Pack, unknown[]>();
  let held = false;
  packHeld.clear();
  for (const got of list) {
    const id = idOf(got);
    if (!isProduct(id)) continue;
    if (isPack(id)) packs.set(id, [...(packs.get(id) ?? []), got]);
    // a pack paid already and a thing owned are not asked about again; `grant` still puts back a lost ride
    const known = isPack(id) ? isKnown(save, id, keysOf(got)) : owns(save, id);
    const c = known ? 'none' : await check(save, id, got);
    if (refused(c)) {
      held = true;
      if (isPack(id)) packHeld.add(id);
      funnel.event('iap', { product: id, step: 'fail', why: c });
    } else if (grant(save, id, keysOf(got))) {
      owe(save, id, got, c);
      gave(id, checked(c));
    }
  }
  for (const id of PACK_IDS) if (!packs.has(id)) settled(save, id);
  if (back.length || JSON.stringify(save.mon) !== was) storeSave(save);
  if (held) tell?.('held');
  // `consumePurchase` takes a product, not an order: with a pack held back it could spend that one, so none of its
  // kind is
  for (const [id, of] of packs) if (!packHeld.has(id)) await spendPacks(save, id, of);
  return back;
}
