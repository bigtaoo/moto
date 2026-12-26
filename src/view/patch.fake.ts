// For the tests of the lab's pages, whose elements are only their html (there is no document in them): what ./patch.ts
// does, on those. Every button has a handler of its own there, so a test can press it.

type El = {
  innerHTML: string;
  /** Not every test's body has it: some hand out one button at a time. */
  querySelectorAll?(sel: string): Iterable<Btn>;
  querySelector(sel: string): Btn | null;
};
type Btn = { onclick: unknown; focus?(o?: object): void };
type On = Record<string, (b: Btn) => void>;

const wired: { el: El; on: On }[] = [];
const all = (el: El, sel: string): Iterable<Btn> => {
  if (el.querySelectorAll) return el.querySelectorAll(sel);
  const b = el.querySelector(sel);
  return b ? [b] : [];
};
const wire = (): void => {
  // the first selector that fits wins: it is hung last
  for (const { el, on } of wired)
    for (const [sel, f] of Object.entries(on).reverse()) for (const b of all(el, sel)) b.onclick = () => f(b);
};

export function patch(el: El, html: string): void {
  el.innerHTML = html;
  wire();
}
/** A promise that does not wait: what comes when a page is drawn whole comes at once too. */
export const done = {
  // biome-ignore lint/suspicious/noThenProperty: that is the point of it
  then(f?: () => void) {
    f?.();
    return done;
  },
} as unknown as Promise<void>;
/** ./patchParts.ts: every part at once. */
export function patchParts(el: El, html: string, how?: { each?: () => void }): Promise<void> {
  patch(el, html);
  how?.each?.();
  return done;
}
/** ./inTurn.ts: every step at once. */
export function inTurn(_: unknown, steps: readonly (() => void)[]): Promise<void> {
  for (const s of steps) s();
  return Promise.resolve();
}
export const after = (f: () => void): void => f();
export const soon = after;
export function taps(el: El, on: On): void {
  wired.push({ el, on });
  wire();
}
export const tap = (b: Btn, f: () => void): void => void (b.onclick = f);
export function focusOn(el: El, ...sels: string[]): void {
  for (const s of sels) {
    const b = el.querySelector(s);
    if (b) return b.focus?.({ preventScroll: true });
  }
}
export const keepFocus = focusOn;
