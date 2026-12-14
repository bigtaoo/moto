// T13 (§3.3.133): whether the store has anything to sell, for the title card's bag icon. A host that takes
// payments can still have nothing for sale -- products not made yet, a catalog that does not load -- and
// a store that opens onto "closed" is a button that lies. So the icon waits for the catalog: src/app/boot.ts
// reads it once at launch (src/platformPay.ts `catalog`, in its own chunk) and says here what it found;
// the title card asks `selling()` and is drawn again when the answer comes in.

let sells = false;
let heard: (() => void) | null = null;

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
