// S15 (§3.3.112): where the ghosts are kept. Each one is a storage key of its own and an index key lists
// them, so the save itself never grows and never waits on a ghost. On a real platform the keys are Bridge
// storage (D4: Playgama's cloud, which Bridge falls back from to the device by itself; Playgama 3.2.1
// allows no other storage); without the Bridge, or on its local mock, they are localStorage, as the save is.
//
// The Bridge documents no size or rate limit, only a quota error, so the ghosts are held well under
// anything a cloud save would mind: CAP.each per ghost (it is not kept past that), CAP.n ghosts and
// CAP.bytes in all. Past either, the one raced least recently goes (`u`, a count in the index: no clock).
// A write that fails drops one more and tries once again; failing that, the ghost lasts for the session.
// T12 (§3.3.132) looked for the real limit again: the docs still name none, and the true one sits on
// Playgama's servers, which only a live Playgama page could probe. Other players' ghosts (`netGhost.ts`)
// stay in memory and are never written here, so T12 adds nothing to what this file stores.

import { live } from './platform';
import { fresh, type Ghost } from './ghostCode';
import { readGhost } from './ghostCheck';
import type { WorldOpts } from './sim/types';

export const CAP = { each: 16_000, n: 8, bytes: 96_000 };

/** A kept ghost in the index: its slot, when it was last raced (or kept), and its size. */
export interface Entry {
  k: string;
  u: number;
  b: number;
}
interface Index {
  /** The last `u` handed out. */
  n: number;
  e: Entry[];
  /** The player turned "race your ghost" off. */
  off?: boolean;
}

/** What the store reads and writes through: Bridge storage, localStorage, or a test's map. */
export interface Kv {
  get(keys: string[]): Promise<unknown[]>;
  set(keys: string[], vals: string[]): Promise<void>;
  del(keys: string[]): Promise<void>;
}

/** The track a free race is on: the division, or a licence class's road by its id (G18a), which goes on from there. */
export const trackOf = (o: Pick<WorldOpts, 'div' | 'road'>): number => o.road ?? o.div ?? 0;

/** The slot a race's ghost is kept in: one per free stage (and week's theme), one for the day. */
export const slotOf = (o: Pick<WorldOpts, 'div' | 'tier' | 'mutator' | 'road'>, daily: boolean): string =>
  daily ? 'd' : `f${trackOf(o)}_${o.tier ?? 0}${o.mutator ? `_${o.mutator}` : ''}`;

/** The same road: a ghost set on another (or at another "+N" level, or length) is no ghost of this one. */
export const sameRoad = (a: WorldOpts, b: WorldOpts): boolean =>
  a.seed === b.seed &&
  a.div === b.div &&
  a.road === b.road &&
  a.tier === b.tier &&
  a.mutator === b.mutator &&
  (a.endless ?? 0) === (b.endless ?? 0) &&
  a.length === b.length;

const IDX = 'ghosts';
const key = (slot: string): string => `ghost_${slot}`;

/** The slots to drop, oldest first, for the rest to fit the caps; `keep` (the one just kept) never goes. */
export function evict(e: Entry[], keep: string): string[] {
  const by = [...e].sort((a, b) => a.u - b.u);
  let n = e.length;
  let bytes = e.reduce((s, x) => s + x.b, 0);
  const out: string[] = [];
  for (const x of by) {
    if (n <= CAP.n && bytes <= CAP.bytes) break;
    if (x.k === keep) continue;
    out.push(x.k);
    n--;
    bytes -= x.b;
  }
  return out;
}

function readIndex(v: unknown): Index {
  try {
    const o = (typeof v === 'string' ? JSON.parse(v) : v) as Index;
    if (!o || !Array.isArray(o.e)) return { n: 0, e: [] };
    const e = o.e.filter((x) => x && typeof x.k === 'string' && Number.isFinite(x.u) && Number.isFinite(x.b));
    return {
      n: Math.max(Number(o.n) || 0, ...e.map((x) => x.u)),
      e,
      off: o.off === true,
    };
  } catch {
    return { n: 0, e: [] };
  }
}

export class GhostStore {
  private idx: Index = { n: 0, e: [] };
  private readonly mem = new Map<string, Ghost>();
  /** A ghost ridden on an older build was dropped: the player is told the track was rebuilt, once. */
  stale = false;
  readonly ready: Promise<void>;

  constructor(private readonly kv: Kv) {
    this.ready = this.load();
  }

  private async load(): Promise<void> {
    try {
      const idx = readIndex((await this.kv.get([IDX]))[0]);
      const vals = idx.e.length ? await this.kv.get(idx.e.map((x) => key(x.k))) : [];
      const gone: string[] = [];
      idx.e = idx.e.filter((x, i) => {
        const g = readGhost(vals[i]);
        if (g && fresh(g)) return (this.mem.set(x.k, g), true);
        if (g) this.stale = true;
        gone.push(x.k);
        return false;
      });
      this.idx = idx;
      if (gone.length) await this.write([], [], gone);
    } catch (e) {
      console.warn('ghosts could not be read', e); // none this session; nothing is written over them
    }
  }

  get on(): boolean {
    return !this.idx.off;
  }

  set on(v: boolean) {
    if (v === this.on) return;
    this.idx.off = !v;
    void this.write([], [], []).catch(() => {});
  }

  /** The ghost in `slot`, raced now: it becomes the last to go. */
  take(slot: string): Ghost | null {
    const g = this.mem.get(slot) ?? null;
    const x = this.idx.e.find((e) => e.k === slot);
    if (g && x) x.u = ++this.idx.n; // written with the next ghost kept: racing one writes nothing
    return g;
  }

  peek(slot: string): Ghost | null {
    return this.mem.get(slot) ?? null;
  }

  get size(): { n: number; bytes: number } {
    return {
      n: this.idx.e.length,
      bytes: this.idx.e.reduce((s, x) => s + x.b, 0),
    };
  }

  /** Keep `g` in `slot`, over what was there. False: too big to keep, or kept for this session only. */
  async put(slot: string, g: Ghost): Promise<boolean> {
    await this.ready;
    const json = JSON.stringify(g);
    if (json.length > CAP.each) return false;
    this.mem.set(slot, g);
    this.idx.e = this.idx.e.filter((x) => x.k !== slot);
    this.idx.e.push({ k: slot, u: ++this.idx.n, b: json.length });
    const gone = this.drop(evict(this.idx.e, slot));
    try {
      await this.write([slot], [json], gone);
      return true;
    } catch (e) {
      // a full store, as like as not: one more goes, and it is tried once more
      console.warn('ghost write failed', e);
      const more = this.drop(
        this.idx.e
          .filter((x) => x.k !== slot)
          .slice(0, 1)
          .map((x) => x.k),
      );
      if (!more.length) return false;
      try {
        await this.write([slot], [json], more);
        return true;
      } catch {
        return false;
      }
    }
  }

  private drop(slots: string[]): string[] {
    for (const k of slots) this.mem.delete(k);
    this.idx.e = this.idx.e.filter((x) => !slots.includes(x.k));
    return slots;
  }

  /** The slots' ghosts and the index in one write, and the dropped ones' keys deleted after it. */
  private async write(slots: string[], vals: string[], gone: string[]): Promise<void> {
    await this.kv.set([...slots.map(key), IDX], [...vals, JSON.stringify(this.idx)]);
    if (gone.length) await this.kv.del(gone.map(key)).catch(() => {});
  }
}

/** `p`, or a rejection after `ms`: a Bridge that never answers must not hold a ghost forever. */
const within = <T>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('ghost storage timed out')), ms))]);

const LOCAL = 'dummy-brawl-g-';

/** The platform's storage: Bridge keys, or localStorage where the save goes there too (src/platform.ts). */
export function platformKv(): Kv {
  const b = live();
  if (b && b.platform.id !== 'mock')
    return {
      get: async (k) => {
        const v = await within(b.storage.get(k), 5000);
        return Array.isArray(v) ? v : [v];
      },
      set: (k, v) => within(b.storage.set(k, v), 10_000),
      del: (k) => within(b.storage.delete(k), 10_000),
    };
  const ls = (f: () => void) => {
    try {
      f();
    } catch {
      /* private mode: the ghosts last for this page */
    }
  };
  return {
    get: async (k) =>
      k.map((x) => {
        try {
          return localStorage.getItem(LOCAL + x);
        } catch {
          return null;
        }
      }),
    // a full localStorage throws, and the store makes room as it would for a full cloud
    set: async (k, v) => k.forEach((x, i) => localStorage.setItem(LOCAL + x, v[i])),
    del: async (k) => ls(() => k.forEach((x) => localStorage.removeItem(LOCAL + x))),
  };
}

let one: GhostStore | null = null;
/** The one store, read the first time it is asked for. */
export const ghostStore = (): GhostStore => (one ??= new GhostStore(platformKv()));
