import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASK_MS, LIE_MS, Pen, type PenHost } from './pen';

// §3.3.261: two pages of the game in one browser and the pen between them, on a lock manager and a channel of the
// test's own (the browser's are gone over in scripts/twoTabs.mjs).

interface Req {
  o: LockOptions;
  cb: (l: object | null) => unknown;
  no: (e: Error) => void;
}

/** What the pages of one browser share. */
class Browser {
  held: Req | null = null;
  queue: Req[] = [];
  chans: { page: Page; onmessage: ((e: { data: unknown }) => void) | null }[] = [];

  private grant(r: Req): void {
    this.held = r;
    void Promise.resolve(r.cb({})).then(() => this.held === r && this.next());
  }
  next(): void {
    this.held = null;
    const r = this.queue.shift();
    if (r) this.grant(r);
  }
  request(o: LockOptions, cb: Req['cb']): Promise<void> {
    return new Promise((_, no) => {
      const r: Req = { o, cb, no };
      const abort = (): Error => new DOMException('gone', 'AbortError');
      if (o.steal) {
        const old = this.held;
        this.held = null;
        old?.no(abort());
        this.grant(r);
      } else if (!this.held) this.grant(r);
      else if (o.ifAvailable) void cb(null);
      else {
        this.queue.push(r);
        o.signal?.addEventListener('abort', () => {
          if (!this.queue.includes(r)) return;
          this.queue = this.queue.filter((q) => q !== r);
          no(abort());
        });
      }
    });
  }
}

class Page implements PenHost {
  log: string[] = [];
  /** Whether what this page writes would land: what src/saveStore.ts `hush` does. */
  hush = false;
  hide = false;
  frozen = false;
  handing: Promise<void> = Promise.resolve();
  mine: Req[] = [];
  pen: Pen;
  constructor(readonly b: Browser) {
    this.pen = new Pen(
      this,
      {
        request: (_n: string, o: LockOptions, cb: Req['cb']) => b.request(o, cb),
      } as unknown as LockManager,
      () => {
        const c = {
          page: this as Page,
          onmessage: null as ((e: { data: unknown }) => void) | null,
          postMessage: (data: unknown) => {
            for (const x of b.chans)
              if (x !== c) queueMicrotask(() => !x.page.frozen && b.chans.includes(x) && x.onmessage?.({ data }));
          },
          close: () => {
            b.chans = b.chans.filter((x) => x !== c);
          },
        };
        b.chans.push(c);
        return c as unknown as BroadcastChannel;
      },
    );
  }
  async hand(): Promise<void> {
    this.log.push('stop');
    await this.handing;
    this.log.push('stored');
    this.hush = true;
  }
  lost(): void {
    this.log.push('lost');
    this.hush = true;
  }
  back(): void {
    this.log.push('back');
  }
  heard(json: string): void {
    this.log.push(`heard ${json}`);
  }
  hidden(): boolean {
    return this.hide;
  }
  /** Closed, crashed or killed: no word, and the browser lets go of its lock. */
  die(): void {
    this.frozen = true;
    this.b.chans = this.b.chans.filter((x) => x.page !== this);
    if (this.pen.mine || (this.pen as unknown as { free: unknown }).free) this.b.next();
  }
}

const go = (ms = 0): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

describe('the pen', () => {
  let b: Browser;
  beforeEach(() => {
    vi.useFakeTimers();
    b = new Browser();
  });
  afterEach(() => void vi.useRealTimers());

  const open = async (hide = false): Promise<Page> => {
    const p = new Page(b);
    p.hide = hide;
    void p.pen.start();
    await go();
    return p;
  };

  it('is had at once by the only page', async () => {
    const a = await open();
    expect(a.pen.mine).toBe(true);
    expect(a.log).toEqual([]);
  });

  it('goes to the page opened last, once the other has stored what it owed', async () => {
    const a = await open();
    let stored = (): void => {};
    a.handing = new Promise((ok) => (stored = ok));
    const c = await open();
    expect([a.pen.mine, c.pen.mine, a.log]).toEqual([false, false, ['stop']]);
    stored();
    await go();
    expect(a.log).toEqual(['stop', 'stored']);
    expect([a.hush, c.pen.mine, c.log]).toEqual([true, true, []]);
  });

  it('is taken from a page that does not answer', async () => {
    const a = await open();
    a.frozen = true;
    const c = await open();
    expect(c.pen.mine).toBe(false);
    await go(ASK_MS);
    expect([a.pen.mine, a.log, c.pen.mine]).toEqual([false, ['lost'], true]);
  });

  it('is never in two hands, whoever asks and however often', async () => {
    const ps = [await open(), await open(), await open()];
    for (const i of [0, 2, 1, 0, 1, 2]) {
      void ps[i].pen.take();
      await go();
      expect(ps.map((p) => p.pen.mine)).toEqual(ps.map((_, k) => k === i));
    }
  });

  it('goes to one of two pages that ask at the same moment', async () => {
    const a = await open();
    const c = new Page(b);
    const d = new Page(b);
    void c.pen.start();
    void d.pen.start();
    await go(ASK_MS * 2);
    expect(a.pen.mine).toBe(false);
    expect([c, d].filter((p) => p.pen.mine)).toHaveLength(1);
    expect([c, d].filter((p) => p.log.includes('lost'))).toHaveLength(1);
  });

  it('is left with the page in view by a tab opened in the background', async () => {
    const a = await open();
    const c = await open(true);
    expect([a.pen.mine, a.log, c.pen.mine, c.log]).toEqual([true, [], false, ['lost']]);
  });

  it('comes back to a page in view when the other is gone, and not before a reload could have asked for it', async () => {
    const a = await open();
    const c = await open();
    c.die();
    await go(LIE_MS - 1);
    expect(a.log).not.toContain('back');
    await go(1);
    expect(a.log).toContain('back');
    await a.pen.take();
    expect(a.pen.mine).toBe(true);
  });

  it('waits for a hidden page to come into view', async () => {
    const a = await open();
    const c = await open();
    a.hide = true;
    c.die();
    await go(LIE_MS * 3);
    expect(a.log).not.toContain('back');
    a.hide = false;
    a.pen.look();
    await go(LIE_MS);
    expect(a.log).toContain('back');
  });

  it('goes at once to the reloaded page, past the one waiting in line', async () => {
    const a = await open();
    const c = await open();
    c.die();
    const c2 = await open();
    expect([a.pen.mine, c2.pen.mine]).toEqual([false, true]);
    await go(LIE_MS * 2);
    expect(a.log).not.toContain('back');
  });

  it('comes back when the page that asked went away before it had it', async () => {
    const a = await open();
    b.chans[0].onmessage?.({ data: { k: 'take' } });
    await go(LIE_MS);
    expect(a.log).toEqual(['stop', 'stored', 'back']);
  });

  it('is taken back only once the handing over is done, which switches the writing off', async () => {
    const a = await open();
    let stored = (): void => {};
    a.handing = new Promise((ok) => (stored = ok));
    b.chans[0].onmessage?.({ data: { k: 'take' } }); // a page that is gone again at once
    void a.pen.take().then(() => a.log.push('took'));
    await go();
    expect([a.pen.mine, a.log]).toEqual([false, ['stop']]);
    stored();
    await go();
    expect([a.pen.mine, a.log]).toEqual([true, ['stop', 'stored', 'took']]);
    await go(LIE_MS * 2);
    expect(a.log).not.toContain('back');
  });

  it('tells the waiting pages what is written, and nobody of what a waiting page would write', async () => {
    const a = await open();
    const c = await open();
    c.pen.wrote('{"cash":5}');
    a.pen.wrote('{"cash":1}');
    await go();
    expect(a.log).toContain('heard {"cash":5}');
    expect(c.log).toEqual([]);
  });

  it('says so where pens are not to be had, and never stops the game there', async () => {
    const mute = (): BroadcastChannel => ({ close: () => {} }) as never;
    const broken: [string, LockManager, () => BroadcastChannel][] = [
      ['refused', { request: () => Promise.reject(new DOMException('no', 'SecurityError')) } as never, mute],
      [
        'thrown',
        {
          request: () => {
            throw new DOMException('no', 'SecurityError');
          },
        } as never,
        mute,
      ],
      ['silent', { request: () => new Promise(() => {}) } as never, mute],
      [
        'no channel',
        { request: () => new Promise(() => {}) } as never,
        () => {
          throw new Error('no');
        },
      ],
    ];
    for (const [what, locks, chan] of broken) {
      const a = new Page(b);
      const p = new Pen(a, locks, chan);
      const got = p.start();
      await go(2500);
      expect([what, await got, a.log, p.drop()]).toEqual([what, false, [], false]);
    }
  });
});
