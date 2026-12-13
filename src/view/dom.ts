// T03: an element that a screen's own markup, written a line above, must hold. Biome's noNonNullAssertion
// is on, so `querySelector(...)!` is gone: this says which selector went missing, where a `!` let the
// screen fail later on "cannot read properties of null" with nothing to say why.

export function need<T extends Element = HTMLElement>(root: ParentNode, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
}
