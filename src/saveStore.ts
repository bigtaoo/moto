// Where the save is kept (T01: split out of src/platform.ts, which hands it the Bridge once it is up).
//
// Three slots (S01): the save; the last save that was read whole, copied once a session (`bak`); and a save
// that could not be read, set aside before anything is written over it (`broken`). On a real platform all
// three are Bridge storage keys -- Playgama 3.2.1 allows no other storage -- so a write that fails is tried
// again through the Bridge, never parked in localStorage. Our own localStorage is only for runs without the
// Bridge, or its local mock (an older save there).
//
// X01: each slot has a lane of its own (`Lane`), and all three fail the same way: tried again, then kept in hand
// for the next save or the player's "try again" (src/saveRetry.ts), with `trouble` saying so until it lands
// (src/view/saveMark.ts shows it).

import { within } from './within';
import type { Bridge } from './bridgeApi';
export type Slot = 'bak' | 'broken';
export interface SaveRead {
  ok: boolean;
  data: string | null;
  backup: string | null;
  /** §3.3.268: why it failed: `late` (no answer in time) or `error`. */
  why?: string;
}

const LOCAL_KEY = 'dummy-brawl-v1';
const KEY = 'save';
const SLOT: Record<Slot, string> = { bak: 'save_bak', broken: 'save_broken' };
const READ_MS = 5000;
/**
 * §3.3.131: a read that failed fast (an error, not the 5 s timeout) is tried once more at boot after this
 * wait; past that the game starts on a fresh career and keeps reading behind it (`readLater`). Before, three
 * reads with backoff kept a slow storage's player on the title card for 17-18 s.
 */
const QUICK_FAIL_MS = 1000;
/** §3.3.131: waits before each read tried again behind the game, each given `LATE_READ_MS` to answer. */
export const LATE_READ_WAITS = [2000, 6000, 18000];
const LATE_READ_MS = 15_000;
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

/** One slot's writes, one at a time: an older text never lands after a newer one. */
class Lane {
  /** The newest text not written yet: waiting for the write in flight, or left over from one that failed. */
  owed: string | null = null;
  busy = false;
  /** The last write ran out of retries, and nothing has landed since. */
  failed = false;
  private tries = 0;
  private shut = false;
  private wake = () => {};

  constructor(
    private send: (json: string) => Promise<unknown> | undefined,
    private changed: () => void,
  ) {}

  put(json: string): void {
    this.owed = json;
    this.shut = false;
    if (this.busy) return;
    this.tries = 0;
    void this.drain();
  }

  /** Try what is owed now, once: a wait between two tries is cut short, and a failure is the last one. */
  again(): void {
    if (!this.failed) return;
    this.tries = WRITE_RETRY_MS.length;
    this.wake();
    if (!this.busy) void this.drain();
  }

  /** Let go of what is owed: it is never written, not even if the write in flight fails. */
  stop(): void {
    this.owed = null;
    this.shut = true;
  }

  private mark(failed: boolean): void {
    if (failed === this.failed) return;
    this.failed = failed;
    this.changed();
  }

  /** No wait in here before the first `send`, nor at all for our own storage, which answers at once. */
  private async drain(): Promise<void> {
    this.busy = true;
    while (this.owed !== null) {
      const json = this.owed;
      this.owed = null;
      let sent: Promise<unknown> | undefined;
      try {
        sent = this.send(json);
        if (sent) await sent;
        this.tries = 0;
        this.mark(false);
      } catch (e) {
        console.warn('Storage write failed', e);
        if (this.shut) break;
        this.owed ??= json; // a newer text that came in meanwhile goes instead
        if (!sent || this.tries >= WRITE_RETRY_MS.length) {
          this.mark(true); // it goes with the next save
          break;
        }
        const ms = WRITE_RETRY_MS[this.tries++];
        await new Promise<void>((r) => {
          this.wake = r;
          setTimeout(r, ms);
        });
      }
    }
    this.busy = false;
  }
}

export class SaveStore {
  private bridge: Bridge | null = null;
  /** False when the save could not be read this session: nothing is written over it. */
  private writable = true;
  /**
   * §3.3.131: the save could not be read at boot and is being read again behind the game: until that read
   * answers, the newest snapshot is kept here (`pending`) rather than written.
   */
  private blind = false;
  private pending: string | null = null;
  /** The last snapshot handed to `write` (src/accountSave.ts compares an account's copy with it). */
  last: string | null = null;
  /** A slot's write ran out of retries: once a session for each slot. */
  onWriteFailed: (what: Slot | 'save') => void = () => {};
  /** X01: `trouble` changed. */
  onTrouble = () => {};
  readonly main = this.lane('save', KEY, null);
  readonly side = { bak: this.lane('bak', SLOT.bak, 'bak'), broken: this.lane('broken', SLOT.broken, 'broken') };

  private lane(what: Slot | 'save', key: string, slot: Slot | null): Lane {
    let told = false;
    const l: Lane = new Lane(
      (json) => {
        const b = this.bridge;
        // our own storage: full, or a private window's, throws here and is not tried again by itself (§3.3.216)
        if (!b) return void localStorage.setItem(localKey(slot), json);
        return (async () => within(b.storage.set([key], [json]), WRITE_MS, 'storage write'))();
      },
      () => {
        if (l.failed && !told) {
          told = true;
          this.onWriteFailed(what);
        }
        this.onTrouble();
      },
    );
    return l;
  }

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
    let why = '';
    let got: SaveRead | null = null;
    if (b) {
      let failed = false;
      for (let i = 0; i < 2; i++) {
        const t0 = performance.now();
        this.reads = i + 1;
        try {
          got = await this.read(b, READ_MS);
          failed = false;
          break;
        } catch (e) {
          failed = true;
          why = performance.now() - t0 >= READ_MS - 50 ? 'late' : 'error';
          console.warn('Bridge storage read failed', e);
          // §3.3.131: a timeout is not tried again here (readLater does, behind the game); a quick error is, once
          if (performance.now() - t0 > QUICK_FAIL_MS) break;
          await wait(400);
        }
      }
      if (failed && !this.own()) {
        this.writable = false;
        this.main.stop();
        return { ok: false, data: null, backup: null, why };
      }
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

  /** The save and the backup slot as the Bridge reads them; null when both are empty. Throws when the read fails. */
  private async read(b: Bridge, ms: number): Promise<SaveRead | null> {
    const [v, k] = await within<unknown[]>(b.storage.get([KEY, SLOT.bak]), ms, 'storage read');
    return str(v) !== null || str(k) !== null ? { ok: true, data: str(v), backup: str(k) } : null;
  }

  /**
   * §3.3.131: after a boot whose read failed (saves off), read again behind the game. Empty: there was never a
   * save here (a new player on a slow storage), so this session's career is the save: writes go back on and
   * the newest snapshot goes now. A save there: saves stay off, as they were, so nothing goes over it. Either
   * way `late` is told what was found (`had`), after how many reads (`tries`) and how long after the boot gave
   * up (`ms`); `never` if no read answers (§3.3.268).
   */
  readLater(
    late: (had: boolean, tries: number, ms: number) => void,
    never: (tries: number, ms: number) => void = () => {},
  ): void {
    if (!this.bridge || this.own()) return;
    this.blind = true;
    const t0 = performance.now();
    void (async () => {
      for (let i = 0; i < LATE_READ_WAITS.length; i++) {
        await wait(LATE_READ_WAITS[i]);
        const b = this.bridge;
        if (!this.blind || !b) return; // held for another reason meanwhile (src/accountSave.ts)
        try {
          const got = await this.read(b, LATE_READ_MS);
          if (!this.blind) return;
          const p = this.pending;
          this.blind = false;
          this.pending = null;
          if (got === null) {
            this.writable = true;
            if (p !== null) this.write(p);
          }
          late(got !== null, i + 1, Math.round(performance.now() - t0));
          return;
        } catch (e) {
          console.warn('Bridge storage read failed again', e);
        }
      }
      never(LATE_READ_WAITS.length, Math.round(performance.now() - t0));
    })();
  }

  /** §3.3.268: how many reads the last `load` took. */
  reads = 0;
  get off(): boolean {
    return !this.writable || this.quiet;
  }
  /** §3.3.261: another page of the game has the pen (src/pen.ts), and this one writes nothing. */
  private quiet = false;
  /** Told of every save handed to the storage. */
  onWrite = (_json: string): void => {};

  /** Write nothing until told otherwise; a write still being tried again is let go of. */
  hush(on: boolean): void {
    this.quiet = on;
    if (!on) return;
    this.main.stop();
    this.side.bak.stop();
  }

  /** The save as the storage has it now; null when there is none, or it could not be read. */
  async peek(): Promise<string | null> {
    return (await this.load()).data;
  }

  /** Write nothing to the save for the rest of this session (a save that could not be read, and no backup). */
  hold(): void {
    this.writable = false;
    this.blind = false;
    this.pending = null;
    this.main.stop();
    this.side.bak.stop(); // the broken save's text still goes: it is set aside in just this case
  }

  write(json: string): void {
    if (this.quiet) return;
    if (!this.writable) {
      if (this.blind) this.pending = json;
      return;
    }
    this.last = json;
    this.main.put(json);
    this.onWrite(json);
    this.side.bak.again(); // X01: a copy that failed goes with the next save, as the save does
    this.side.broken.again();
  }

  /** One of the side slots: a lane of its own, so it never holds up the save. */
  slot(slot: Slot, json: string): void {
    if (!this.quiet) this.side[slot].put(json);
  }

  /**
   * X01: what is not being kept. 'save': the progress since the last write that landed, gone on a reload.
   * 'copy': the save is kept and its backup is not. A session that writes nothing has no say about copies.
   */
  get trouble(): 'save' | 'copy' | null {
    if (this.main.failed) return 'save';
    return this.writable && (this.side.bak.failed || this.side.broken.failed) ? 'copy' : null;
  }

  /** Resolves once no save write is in flight (S11: deleting the save reloads the page after it). */
  async settled(): Promise<void> {
    while (this.main.busy) await wait(100);
  }
}

/** The game's one save store. */
export const store = new SaveStore();
