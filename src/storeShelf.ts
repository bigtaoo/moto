// T13 (§3.3.133): whether the store has anything to sell, for the title card's bag icon. A host that takes
// payments can still have nothing for sale -- products not made yet, a catalog that does not load -- and
// a store that opens onto "closed" is a button that lies. So the icon waits for the catalog: src/app/boot.ts
// reads it once at launch (src/platformPay.ts `catalog`, in its own chunk) and says here what it found;
// the title card asks `selling()` and is drawn again when the answer comes in.
// §3.3.135: a read that fails (a phone's network drops for a moment) no longer hides the store for the whole
// session: each return to the title card reads again, `GAP_MS` apart, at most `RETRIES` times, until one
// finds something to sell.

/** How long after the last read the title card may read again, and how many times a session retries. */
export const GAP_MS = 20_000;
export const RETRIES = 3;

let sells = false;
let heard: (() => void) | null = null;
let reader: (() => Promise<boolean>) | null = null;
let last = Number.NEGATIVE_INFINITY;
let tries = 0;
let busy = false;

/** Whether the catalog priced anything this session. */
export const selling = (): boolean => sells;

/** What the launch's catalog read found; the title is drawn again if that changed what it shows. */
export function setSelling(v: boolean): void {
  if (sells === v) return;
  sells = v;
  heard?.();
}

/** The title card's redraw, called when `selling()` changes (the latest one drawn replaces the last). */
export function onSelling(fn: () => void): void {
  heard = fn;
}

async function ask(now: number): Promise<void> {
  if (!reader || busy) return;
  busy = true;
  last = now;
  try {
    setSelling(await reader());
  } catch {
    // the read is soft already; a throw counts as nothing for sale
  } finally {
    busy = false;
  }
}

/** The launch: how to read the catalog (true when it prices something), read once now. */
export function setReader(read: () => Promise<boolean>, now: number): Promise<void> {
  reader = read;
  tries = 0;
  return ask(now);
}

/** The title card is up again: read once more if nothing is for sale yet and a retry is due. */
export function recheck(now: number): Promise<void> | undefined {
  if (sells || !reader || busy || tries >= RETRIES || now - last < GAP_MS) return undefined;
  tries++;
  return ask(now);
}
