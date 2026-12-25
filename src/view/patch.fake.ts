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
export function taps(el: El, on: On): void {
  wired.push({ el, on });
  wire();
}
export function focusOn(el: El, ...sels: string[]): void {
  for (const s of sels) {
    const b = el.querySelector(s);
    if (b) return b.focus?.({ preventScroll: true });
  }
}
export const keepFocus = focusOn;
