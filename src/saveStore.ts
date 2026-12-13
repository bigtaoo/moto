// Where the save is kept (T01: split out of src/platform.ts, which hands it the Bridge once it is up).
//
// Three slots (S01): the save; the last save that was read whole, copied once a session (`bak`); and a save
// that could not be read, set aside before anything is written over it (`broken`). On a real platform all
// three are Bridge storage keys -- Playgama 3.2.1 allows no other storage -- so a write that fails is tried
// again through the Bridge, never parked in localStorage. Our own localStorage is only for runs without the
// Bridge, or its local mock (an older save there).

import { within } from './within';
import type { Bridge } from './bridgeApi';
export type Slot = 'bak' | 'broken';
export interface SaveRead {
  ok: boolean;
  data: string | null;
  backup: string | null;
}

const LOCAL_KEY = 'dummy-brawl-v1';
const KEY = 'save';
const SLOT: Record<Slot, string> = { bak: 'save_bak', broken: 'save_broken' };
const READ_MS = 5000;
const WRITE_MS = 10_000;
/** Waits before each retry of a failed write. Past the last one the snapshot waits for the next save. */
export const WRITE_RETRY_MS = [1000, 3000, 9000];

const localKey = (slot: Slot | null) => (slot ? `${LOCAL_KEY}-${slot}` : LOCAL_KEY);
const str = (v: unknown): string | null =>
  v === null || v === undefined || v === '' ? null : typeof v === 'string' ? v : JSON.stringify(v);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** How far a save's JSON has got: lifetime races (`played`; `races` before v5), then when it was written. */
function progress(json: string | null): [number, number] {
  try {
    const s = JSON.parse(json as string);
    return [Number(s.played ?? s.races) || 0, Number(s.at) || 0];
  } catch {
    return [-1, 0];
  }
}

/** T01: save `a` is further on than save `b` (more races; on a tie, written later). No save is behind any. */
export function ahead(a: string | null, b: string | null): boolean {
  const [pa, ta] = progress(a);
  const [pb, tb] = progress(b);
  return pa > pb || (pa === pb && ta > tb);
}

export class SaveStore {
  private bridge: Bridge | null = null;
  /** False when the save could not be read this session: nothing is written over it. */
  private writable = true;
  /** The newest snapshot waiting for the write in flight: writes go one at a time, so an older one never lands last. */
  private queued: string | null = null;
  private writing = false;
  /** A write ran out of retries this session: `onWriteFailed` has been told, and is told once. */
  private failed = false;
  /** The last snapshot handed to `write` (src/accountSave.ts compares an account's copy with it). */
  last: string | null = null;
  onWriteFailed = () => {};

  /** The Bridge, once it is up (src/platform.ts); without one the save is our own localStorage's. */
  attach(b: Bridge | null): void {
    this.bridge = b;
  }

  private own(): boolean {
    return !this.bridge || this.bridge.platform.id === 'mock';
  }

  /**
   * The saved game as JSON (null: there is none yet) and the backup slot's, or `ok: false` when they could
   * not be read. A read that failed is not an empty save: writing a fresh career over it would wipe the
   * player's progress, so the game then plays without writing (`off`).
   */
  async load(): Promise<SaveRead> {
    const b = this.bridge;
    let got: SaveRead | null = null;
    if (b) {
      let failed = false;
      for (let i = 0; i < 3; i++) {
        try {
          const [v, k] = await within<unknown[]>(b.storage.get([KEY, SLOT.bak]), READ_MS, 'storage read');
          failed = false;
          if (str(v) !== null || str(k) !== null) got = { ok: true, data: str(v), backup: str(k) };
          break;
        } catch (e) {
          failed = true;
          console.warn('Bridge storage read failed', e);
          await wait(400 * (i + 1));
        }
      }
      if (failed && !this.own()) return ((this.writable = false), { ok: false, data: null, backup: null });
    }
    if (!this.own()) return got ?? { ok: true, data: null, backup: null };
    let mine: SaveRead = { ok: true, data: null, backup: null };
    try {
      mine = {
        ok: true,
        data: localStorage.getItem(localKey(null)),
        backup: localStorage.getItem(localKey('bak')),
      };
    } catch {
      /* private mode */
    }
    // T01: a copy in both places (the mock's storage and an older save of our own): the one further on
    return got && !ahead(mine.data, got.data) ? got : mine;
  }

  get off(): boolean {
    return !this.writable;
  }
  /** Write nothing to the save for the rest of this session (a save that could not be read, and no backup). */
  hold(): void {
    this.writable = false;
  }

  write(json: string): void {
    if (!this.writable) return;
    this.last = json;
    if (this.bridge) {
      this.queued = json;
      if (!this.writing) void this.drain();
      return;
    }
    try {
      localStorage.setItem(localKey(null), json);
    } catch {
      /* private mode: progress lasts for this page */
    }
  }

  /** One of the side slots, written once: they are not on the save's queue, and a failure there costs nothing. */
  slot(slot: Slot, json: string): void {
    const b = this.bridge;
    if (!b) {
      try {
        localStorage.setItem(localKey(slot), json);
      } catch {
        /* private mode */
      }
      return;
    }
    const warn = (e: unknown) => console.warn(`Bridge storage ${slot} write failed`, e);
    try {
      within(b.storage.set([SLOT[slot]], [json]), WRITE_MS, 'storage write').catch(warn);
    } catch (e) {
      warn(e);
    }
  }

  /** Resolves once no save write is in flight (S11: deleting the save reloads the page after it). */
  async settled(): Promise<void> {
    while (this.writing) await wait(100);
  }

  private async drain(): Promise<void> {
    this.writing = true;
    let tries = 0;
    while (this.queued !== null) {
      const json = this.queued;
      this.queued = null;
      try {
        const b = this.bridge;
        if (!b) throw new Error('Bridge gone'); // detached mid-queue: counted as a failed write, as before
        await within(b.storage.set([KEY], [json]), WRITE_MS, 'storage write');
        tries = 0;
      } catch (e) {
        console.warn('Bridge storage write failed', e);
        this.queued ??= json; // a newer snapshot that came in meanwhile goes instead
        if (tries >= WRITE_RETRY_MS.length) {
          // out of retries: it goes with the next save, and the player is told once
          if (!this.failed) {
            this.failed = true;
            this.onWriteFailed();
          }
          break;
        }
        await wait(WRITE_RETRY_MS[tries++]);
      }
    }
    this.writing = false;
  }
}

/** The game's one save store. */
export const store = new SaveStore();
