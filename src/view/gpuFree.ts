// X06: whether the graphics card answers. To make a WebGL context, to give one back, to size one or to read a picture off
// one, the page stops until the browser's graphics process has got to it, and that is held up half a second now and then
// by its driver (measured on an Intel laptop: at any draw, the scene's own included). So whoever is about to do one of
// those asks here first: a mark is put at the end of what the graphics card has to do, and it is looked at again and
// again, which costs nothing, until it is reached.

/** How long it is waited for at the most, ms: after that the work is done whatever it costs. */
export const PATIENCE = 1500;
const LOOKS = 4;

/** A mark behind everything asked of `c` so far; what it returns says whether it is reached (or not worth waiting for). */
export function mark(c: WebGL2RenderingContext): () => boolean {
  const from = performance.now();
  let sync = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0);
  c.flush();
  return () => {
    if (!sync) return true;
    if (c.getSyncParameter(sync, c.SYNC_STATUS) === c.UNSIGNALED && performance.now() - from < PATIENCE) return false;
    c.deleteSync(sync);
    sync = null;
    return true;
  };
}

/** Calls `f` in a task of its own once `reached` says so. */
export function once(reached: () => boolean, f: () => void): void {
  const look = (): void => {
    if (reached()) f();
    else setTimeout(look, LOOKS);
  };
  setTimeout(look);
}

/** The game's own canvas: its context is always there. */
function own(): WebGL2RenderingContext | null {
  const c = document.querySelector<HTMLCanvasElement>('canvas#c')?.getContext?.('webgl2') ?? null;
  return c?.isContextLost() ? null : c;
}

/** Calls `f` in a task of its own once the graphics card has got through what it has to do now. */
export function whenFree(f: () => void): void {
  const c = own();
  once(c ? mark(c) : () => true, f);
}

/** What is drawn on `c` now, `size` square, asked for without waiting: `reached` says when it is there, and `url` is then
 *  the PNG that the canvas's own `toDataURL` would have made, which asks the graphics card and stands still until it is
 *  answered. */
export function readLater(c: WebGL2RenderingContext, size: number): { reached: () => boolean; url: () => string } {
  const into = c.createBuffer();
  c.bindBuffer(c.PIXEL_PACK_BUFFER, into);
  c.bufferData(c.PIXEL_PACK_BUFFER, size * size * 4, c.STREAM_READ);
  c.readPixels(0, 0, size, size, c.RGBA, c.UNSIGNED_BYTE, 0);
  c.bindBuffer(c.PIXEL_PACK_BUFFER, null);
  const url = (): string => {
    const px = new Uint8Array(size * size * 4);
    c.bindBuffer(c.PIXEL_PACK_BUFFER, into);
    c.getBufferSubData(c.PIXEL_PACK_BUFFER, 0, px);
    c.bindBuffer(c.PIXEL_PACK_BUFFER, null);
    c.deleteBuffer(into);
    const flat = document.createElement('canvas');
    flat.width = flat.height = size;
    const to = flat.getContext('2d', { willReadFrequently: true }); // kept in memory, not on the graphics card
    if (!to) return '';
    const img = to.createImageData(size, size);
    upright(px, img.data, size);
    to.putImageData(img, 0, 0);
    return flat.toDataURL('image/png');
  };
  return { reached: mark(c), url };
}

/** WebGL's rows run from the bottom up, and its colours are multiplied by how solid they are. */
export function upright(px: Uint8Array, out: Uint8ClampedArray, size: number): void {
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = ((size - 1 - y) * size + x) * 4;
      const o = (y * size + x) * 4;
      const a = px[i + 3];
      for (let k = 0; k < 3; k++) out[o + k] = a ? (px[i + k] * 255) / a : 0;
      out[o + 3] = a;
    }
}
