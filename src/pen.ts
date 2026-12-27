// §3.3.261: one pen for the save. The save is written whole, so of two pages of the game open in one browser the
// later write used to undo whatever the other had earned. Now one page at a time writes: the one opened last, or
// the one the player last said "play here" on (src/app/onePage.ts does the stopping, the notice and the reading).
//
// The pen is a Web Lock: the browser lets go of it by itself when its page is closed, crashes or is killed, so
// nobody is locked out. A BroadcastChannel asks its holder to put down what it still owes first. A holder that does
// not answer (a frozen tab) has it taken away. Without either of the two every page writes, as before.

import { within } from './within';

export const PEN = 'dummy-brawl-save';
/** How long a holder may take to answer before the pen is taken from it, ms. */
export const ASK_MS = 2500;
/** How long the lock manager may take over a lock that is free or not, ms: it answers at once or is broken (half a
 *  second was seen with fourteen browsers starting together). */
const FREE_MS = 2500;
/** How long the pen lies free before a page that is in view picks it up again, ms: a page being reloaded has that
 *  long to come back for it. */
export const LIE_MS = 3000;

export interface PenHost {
  /** Stop the game, store what is owed and write nothing more. Resolves when that is on its way to the storage. */
  hand(): Promise<void>;
  /** The pen was taken without asking, or this page never had it: stop, and write nothing at all. */
  lost(): void;
  /** The pen lies free and the player is looking at this page. */
  back(): void;
  /** Another page wrote this save. */
  heard(json: string): void;
  hidden(): boolean;
}

type Said = { k: 'take' | 'given' } | { k: 'wrote'; json: string };

const sleep = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

export class Pen {
  /** Whether this page may write. */
  mine = false;
  private chan: BroadcastChannel | null = null;
  /** Lets go of the lock, while this page has it (it can have it and not write: `lie`). */
  private free: (() => void) | null = null;
  /** The request standing in line, while there is one. */
  private line: AbortController | null = null;
  private taking = false;
  private giving = false;
  /** This page's last handing over, done once it writes nothing more. */
  private handed: Promise<void> = Promise.resolve();
  private given = (): void => {};
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly host: PenHost,
    private readonly locks: LockManager,
    private readonly open: () => BroadcastChannel,
  ) {}

  /** At the boot, before the save is read. False: pens are not to be had here, and the page writes as it always did. */
  async start(): Promise<boolean> {
    let got = false;
    try {
      this.chan = this.open();
      this.chan.onmessage = (e: MessageEvent<Said>) => this.hear(e.data);
      got = await within(this.ask({ ifAvailable: true }), FREE_MS, 'the pen');
    } catch {
      this.chan?.close();
      this.chan = null;
      this.taking = true; // a lock that is given after all changes nothing any more
      return false;
    }
    if (got) this.mine = true;
    // a tab opened in the background takes nothing from the one being played
    else if (this.host.hidden()) this.lose();
    else await this.take();
    return true;
  }

  /** Take the pen, from whoever has it. */
  async take(): Promise<void> {
    clearTimeout(this.timer);
    if (this.mine || this.taking) return;
    this.taking = true;
    this.line?.abort();
    // "play here" while this page is still handing over: its end switches the writing off, so on again only after it
    if (this.giving) await this.handed;
    if (!this.free) {
      const line = new AbortController();
      const given = new Promise<void>((ok) => (this.given = ok));
      // in line as well: a page being closed or reloaded answers no more, and lets go in a moment
      const got = this.ask({ signal: line.signal }).catch(() => false);
      this.say({ k: 'take' });
      await Promise.race([got, given, sleep(ASK_MS)]);
      line.abort();
      const broken = !this.free && !(await within(this.ask({ steal: true }), FREE_MS, 'the pen').catch(() => false));
      this.taking = false;
      // taken away again in the same moment: the other page is the later one. Not to be had at all: write, as before
      if (!this.free && !broken) return this.lose();
    }
    this.taking = false;
    this.mine = true;
  }

  /** Whether the pen lies free with nobody writing: asked again when the page comes into view. */
  look(): void {
    clearTimeout(this.timer);
    if (!this.mine && !this.taking && this.free)
      this.timer = setTimeout(() => {
        if (!this.mine && !this.taking && this.free && !this.host.hidden()) this.host.back();
      }, LIE_MS);
  }

  /** This page's writes, for those that wait (their own read may come from a copy the platform keeps). */
  wrote(json: string): void {
    if (this.mine) this.say({ k: 'wrote', json });
  }

  /** Back from the browser's back-forward cache: what this page held may be anyone's. False: it never had a pen. */
  drop(): boolean {
    if (!this.chan) return false;
    this.mine = false;
    this.free?.();
    this.free = null;
    return true;
  }

  private say(m: Said): void {
    try {
      this.chan?.postMessage(m);
    } catch {
      /* a channel that is gone: the pen is taken after the wait */
    }
  }

  private hear(m: Said): void {
    if (m.k === 'wrote') this.host.heard(m.json);
    else if (m.k === 'given') this.given();
    else if (this.taking || this.giving)
      return; // both are taking it: the later one has it; or it is on its way
    else if (this.mine) void this.give();
    else if (this.free) this.say({ k: 'given' });
  }

  private async give(): Promise<void> {
    this.mine = false;
    this.giving = true;
    this.handed = this.host.hand().catch(() => {});
    await this.handed;
    this.giving = false;
    // the lock stays here until it is taken: whoever asked may have gone meanwhile, and then this page has it still
    this.say({ k: 'given' });
    this.look();
  }

  private lose(): void {
    this.mine = false;
    this.host.lost();
    void this.wait();
  }

  /** In line for the lock, until the page that writes is gone. */
  private async wait(): Promise<void> {
    this.line = new AbortController();
    if (!(await this.ask({ signal: this.line.signal }).catch(() => false))) return;
    if (this.mine || this.taking) return;
    this.say({ k: 'given' });
    this.look();
  }

  /** Ask for the lock and keep it. False: `ifAvailable`, and it was not. */
  private ask(o: LockOptions): Promise<boolean> {
    return new Promise((ok, no) => {
      let free = (): void => {};
      const held = new Promise<void>((r) => (free = r));
      this.locks
        .request(PEN, o, (lock) => {
          if (!lock) return ok(false);
          this.free = free;
          ok(true);
          return held;
        })
        .catch((e) => {
          no(e);
          if (this.free !== free) return;
          this.free = null; // taken away
          if (this.taking) return;
          if (this.mine) this.lose();
          else void this.wait();
        });
    });
  }
}
