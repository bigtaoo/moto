// S15 (§3.3.112): a race kept as a ghost. A replay (src/sim/replay.ts) is the race's options and the
// player's input on every tick it changed; this packs its rows into a few bytes each so one race fits a
// Bridge storage key, and unpacks them to the very numbers that were recorded. Played back on the same
// SIM_VERSION the rows reproduce the race exactly, which the ghost needs and src/ghost.test.ts proves.
//
// A row is one byte of flags, then (only when the tick is not the next one) a varint of the ticks since
// the last row, then (only when the finger moved) a varint of the drag target's move in centimetres.
// The drag target is held to whole centimetres by the race (src/app/race.ts) before the world sees it,
// so the decoded number is the same double the world was fed; a row that is not -- a steer other than
// -1/0/1, a target off the grid -- makes the whole race unpackable, and it is not kept rather than kept wrong.

import { SIM_VERSION, TICK_HZ } from './sim/config';
import type { InputRow, Replay } from './sim/replay';
import type { WorldOpts } from './sim/types';
import type { World } from './sim/world';

/** One kept race: what Replay holds, with the rows packed, and the number it is a best of. */
export interface Ghost {
  /** SIM_VERSION it was ridden on; any other build cannot play it back. */
  v: number;
  o: WorldOpts;
  end: number;
  h: string;
  /** What it is the best of: the tick the line was crossed on (a free race) or the day's score (the daily). */
  s: number;
  /** The rows, packed and in base64. */
  d: string;
}

const STEER = [-1, 0, 1];
/** Bits of a row's flag byte. */
const B = {
  brake: 4,
  attack: 8,
  charge: 16,
  taunt: 32,
  x: 64,
  dt: 128,
} as const;

function varint(out: number[], n: number): void {
  while (n > 127) {
    out.push((n & 127) | 128);
    n = Math.floor(n / 128);
  }
  out.push(n);
}

const zig = (n: number): number => (n < 0 ? -2 * n - 1 : 2 * n);
const unzig = (n: number): number => (n % 2 ? -(n + 1) / 2 : n / 2);

/** The rows packed, or null when one of them cannot be unpacked to exactly what it was. */
export function packRows(rows: InputRow[]): string | null {
  const out: number[] = [];
  let tick = -1;
  let x: number | null = null;
  let cm = 0;
  for (const [t, tx, steer, brake, bits] of rows) {
    const s = STEER.indexOf(steer);
    if (s < 0 || t <= tick || (brake !== 0 && brake !== 1) || bits & ~13) return null;
    const c = tx === null ? 0 : Math.round(tx * 100);
    if (tx !== null && (c / 100 !== tx || Math.abs(c) > 1e6)) return null;
    let f = s | (brake ? B.brake : 0) | (bits & 1 ? B.attack : 0) | (bits & 4 ? B.charge : 0);
    if (bits & 8) f |= B.taunt;
    if (tx !== x) f |= B.x;
    if (t - tick !== 1) f |= B.dt;
    out.push(f);
    if (f & B.dt) varint(out, t - tick);
    if (f & B.x) {
      varint(out, tx === null ? 0 : zig(c - cm) + 1);
      if (tx !== null) cm = c;
    }
    tick = t;
    x = tx;
  }
  let bin = '';
  for (let i = 0; i < out.length; i += 4096) bin += String.fromCharCode(...out.slice(i, i + 4096));
  return btoa(bin);
}

/** The rows back from `packRows`; throws on a string it did not write. */
export function unpackRows(d: string): InputRow[] {
  const bin = atob(d);
  let i = 0;
  const byte = (): number => {
    if (i >= bin.length) throw new Error('ghost rows cut short');
    return bin.charCodeAt(i++);
  };
  const read = (): number => {
    let n = 0;
    let m = 1;
    for (;;) {
      const b = byte();
      n += (b & 127) * m;
      if (b < 128) return n;
      m *= 128;
    }
  };
  const rows: InputRow[] = [];
  let tick = -1;
  let x: number | null = null;
  let cm = 0;
  while (i < bin.length) {
    const f = byte();
    if ((f & 3) > 2) throw new Error('ghost row has no steer');
    tick += f & B.dt ? read() : 1;
    if (f & B.x) {
      const v = read();
      if (v === 0) x = null;
      else {
        cm += unzig(v - 1);
        x = cm / 100;
      }
    }
    const bits = (f & B.attack ? 1 : 0) | (f & B.charge ? 4 : 0) | (f & B.taunt ? 8 : 0);
    rows.push([tick, x, STEER[f & 3], f & B.brake ? 1 : 0, bits]);
  }
  return rows;
}

/** A finished race as a ghost, or null when its rows cannot be packed. */
export function toGhost(r: Replay, s: number): Ghost | null {
  const d = packRows(r.rows);
  return d === null ? null : { v: r.v, o: r.opts, end: r.end, h: r.hash, s, d };
}

/** The replay a ghost was made from (it must be this build's SIM_VERSION to be played). */
export const toReplay = (g: Ghost): Replay => ({ v: g.v, opts: g.o, rows: unpackRows(g.d), end: g.end, hash: g.h });

/** A ghost out of storage, or null for junk. One from another SIM_VERSION is read, and found stale by the caller. */
export function readGhost(v: unknown): Ghost | null {
  try {
    const g = (typeof v === 'string' ? JSON.parse(v) : v) as Ghost;
    const ok =
      g &&
      typeof g === 'object' &&
      typeof g.v === 'number' &&
      typeof g.d === 'string' &&
      typeof g.end === 'number' &&
      typeof g.s === 'number' &&
      typeof g.o?.seed === 'number';
    return ok ? g : null;
  } catch {
    return null;
  }
}

export const fresh = (g: Ghost): boolean => g.v === SIM_VERSION;

/**
 * A free race's score, in ticks: the time its results card shows (src/free.ts: the race's clock when it ends,
 * which is 1.6 s after the player crossed the line), so the ghost's time and the card's are one number; 0 when
 * the player never crossed it.
 */
export const finTicks = (w: World): number => (w.player.finished ? Math.round(w.time * TICK_HZ) : 0);
