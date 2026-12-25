// The web build's icons (P06), drawn here at build time: the title card's crash-test circle, the same four
// quarters as index.html's favicon and scripts/store_covers.py's badge. A PNG by hand, so the build needs no
// picture library and the repository holds no picture.
import { crc32, deflateSync } from 'node:zlib';

const INK = [22, 22, 26];
const YELLOW = [242, 194, 48];
/** The page behind the game: src/style.tokens.css `--sky-far`. */
export const SKY = [191, 226, 242];
/** Samples per pixel, each way. */
const FINE = 4;

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(size, rgba) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA
  const rows = Buffer.alloc(size * (size * 4 + 1)); // each row behind its filter byte, 0
  for (let y = 0; y < size; y++) rgba.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** The circle `size` pixels square, `share` of it wide, on `ground` (null: nothing behind it). */
export function icon(size, share, ground) {
  const rgba = Buffer.alloc(size * size * 4);
  const r = (size * share) / 2;
  const inner = r * (6 / 7);
  const mid = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      let hit = 0;
      for (let i = 0; i < FINE * FINE; i++) {
        const dx = x + ((i % FINE) + 0.5) / FINE - mid;
        const dy = y + (Math.floor(i / FINE) + 0.5) / FINE - mid;
        const d = dx * dx + dy * dy;
        const c = d > r * r ? ground : d > inner * inner || dx * dy < 0 ? INK : YELLOW;
        if (!c) continue;
        hit++;
        for (let k = 0; k < 3; k++) sum[k] += c[k];
      }
      if (!hit) continue;
      const at = (y * size + x) * 4;
      for (let k = 0; k < 3; k++) rgba[at + k] = Math.round(sum[k] / hit);
      rgba[at + 3] = Math.round((255 * hit) / (FINE * FINE));
    }
  }
  return png(size, rgba);
}
