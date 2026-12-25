// The UI audit's rule for the red button that asks "Sure?" (X03): its words must be read before it is pressed again.
// `faint` runs in the page, sent over as its own source text (as probe.mjs's `probe` is).

/** Every `.sure` button that shows and whose words stand out from it by less than 4.5 to 1: which, and by how much. */
export function faint() {
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  // any colour CSS can write (`color-mix()` comes back as `color(srgb ...)`), as red, green, blue and how solid
  const rgba = (css) => {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = css;
    pen.fillRect(0, 0, 1, 1);
    return [...pen.getImageData(0, 0, 1, 1).data];
  };
  const light = (css) => {
    const [r, g, b] = rgba(css).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  /** What an element's words stand on: the nearest solid ground under them. */
  const ground = (e) => {
    for (let at = e; at; at = at.parentElement) {
      const c = getComputedStyle(at).backgroundColor;
      if (rgba(c)[3] > 250) return c;
    }
    return '#fff';
  };
  const found = [];
  for (const b of document.querySelectorAll('button.sure')) {
    if (!b.getClientRects().length) continue;
    const said = [b, ...b.querySelectorAll('*')].filter((e) =>
      [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()),
    );
    const least = Math.min(
      ...said.map((e) => {
        const [x, y] = [light(getComputedStyle(e).color), light(ground(e))].sort((p, q) => q - p);
        return (x + 0.05) / (y + 0.05);
      }),
    );
    if (least < 4.5) found.push(`${b.className} ${least.toFixed(1)}`);
  }
  return found;
}
