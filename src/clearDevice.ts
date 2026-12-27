// P10: what the data page (src/view/dataPage.ts) can take away: the player's records on our collector, and all
// this device (or the platform's storage for the game) holds of them. Two things, and in this order: the id is
// all that ties the records to the player, and it goes with the save.

import { identify, newPlayerId, telemetryUrl } from './collect';
import { platformKv } from './ghostStore';
import { parseSave, storeSave, type Save } from './meta';
import { keepPaid } from './paidGoods';
import { inLine, strike, strikeBook } from './payBook';
import { live } from './platform';
import { store } from './saveStore';
import { within } from './within';

const ASK_MS = 10_000;

/** Where a player's records are deleted: the collector's address, `/c` becoming `/forget` (server/forget.ts).
 *  '' in a build with no collector: it has no records of anybody. */
export function forgetUrl(): string {
  const c = telemetryUrl();
  return /\/c$/.test(c) ? c.replace(/\/c$/, '/forget') : '';
}

/**
 * Ask the collector to delete what it has under this save's id. True once it has taken the request down; the
 * player then goes on under a new id, so nothing recorded from now on is tied to the old one.
 */
export async function forgetRecords(save: Save): Promise<boolean> {
  try {
    // text/plain, as the events are: no preflight (src/collect.ts)
    const body = JSON.stringify({ uid: save.uid });
    const r = await within(fetch(forgetUrl(), { method: 'POST', body, credentials: 'omit' }), ASK_MS, 'forget');
    if (r.status !== 202) return false;
  } catch {
    return false;
  }
  save.uid = newPlayerId();
  storeSave(save);
  identify(save.uid);
  return true;
}

/**
 * A save with nothing in it but what was paid for with real money and is not used up; and the orders of the cash
 * packs, without their cash, so that no launch takes one for a purchase that never arrived (src/payBook.ts).
 */
export function emptySave(save: Save): Save {
  const s = parseSave(null);
  for (const k of ['noAds', 'starter', 'packDue'] as const) if (save.mon[k]) s.mon[k] = true;
  for (const k of ['paid', 'packFor', 'due'] as const) if (save.mon[k]) s.mon[k] = save.mon[k];
  strikeBook(s.mon);
  keepPaid(s);
  return s;
}

/** The Bridge's keys beside the save (src/saveStore.ts), and our own storage's. */
const SIDE = ['save_bak', 'save_broken'];
const OWN = 'dummy-brawl-';

/** Our own storage's keys: `ghosts` as well as the save's copies; `main`: the save there too. */
function clearOwn(main: boolean): void {
  try {
    for (const k of Object.keys(localStorage))
      if (k === 'db.mpReport' || (k.startsWith(OWN) && (main || k !== `${OWN}v1`))) localStorage.removeItem(k);
  } catch {
    /* a private window: there is nothing in it to clear */
  }
}

async function clearSides(): Promise<void> {
  const kv = platformKv();
  const [raw] = await kv.get(['ghosts']);
  let slots: string[] = [];
  try {
    const o = (typeof raw === 'string' ? JSON.parse(raw) : raw) as { e?: { k: string }[] } | null;
    slots = (o?.e ?? []).map((x) => `ghost_${x.k}`);
  } catch {
    /* an index that cannot be read names no ghost */
  }
  await kv.del([...slots, 'ghosts']);
  const b = live();
  if (b) await within(b.storage.delete(SIDE), ASK_MS, 'storage delete');
  clearOwn(false);
}

/**
 * Clear the device: the ghosts and the copies first, then the empty save over the old one, which is also what
 * replaces the platform's online copy. True: all of it is gone and nothing more is written; start the page over.
 * False: something would not go; the game plays on with the save it has.
 */
export async function clearDevice(save: Save): Promise<boolean> {
  try {
    // a pack being paid just now is in the save before it goes, or comes after; an open purchase window is not waited for
    await within(
      inLine(async () => {}),
      ASK_MS,
      'purchases',
    );
  } catch {
    return false;
  }
  return inLine(() => clear(save));
}

async function clear(save: Save): Promise<boolean> {
  if (store.off || store.trouble) return false;
  try {
    await store.settled();
    await clearSides();
  } catch (e) {
    console.warn('clearing the device failed', e);
    return false;
  }
  if (store.off) return false; // §3.3.261: another tab took the save over meanwhile
  const empty = emptySave(save);
  storeSave(empty);
  const mine = store.last;
  await store.settled();
  if (store.main.failed || store.last !== mine) {
    storeSave(save);
    return false;
  }
  store.hold(); // nothing the page still has in hand goes over it
  await strike(empty); // not before the save is gone: until then the receipt may have to pay it back
  if (live()) clearOwn(true); // a save from before the Bridge; without one the empty save is there
  return true;
}
