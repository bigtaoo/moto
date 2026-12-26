import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collector } from '../../server/index';
import type { ClientMsg, ServerMsg } from '../../server/mpProtocol';
import { Session, type EndWhy, type SessionHooks } from './session';

// §3.3.255: a race the relay ended closes its socket. It did not: the session called itself done before it
// closed, so the socket stayed open and counted against the relay's eight per address.

const REASONS = ['finish', 'desync', 'cap'] as const;

/** What a session told its race, in order. */
class Told implements SessionHooks {
  readonly said: string[] = [];
  onMsg: (m: ServerMsg) => void = () => {};
  msg(m: ServerMsg): void {
    this.onMsg(m);
  }
  reconnecting(): void {
    this.said.push('reconnecting');
  }
  back(): void {
    this.said.push('back');
  }
  end(why: EndWhy): void {
    this.said.push(`end ${why}`);
  }
}

describe('a session on a socket of the test’s own', () => {
  class FakeSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSED = 3;
    static all: FakeSocket[] = [];
    readyState = FakeSocket.CONNECTING;
    onopen: (() => void) | null = null;
    onmessage: ((ev: { data: string }) => void) | null = null;
    onclose: ((ev: { code: number }) => void) | null = null;
    closes = 0;
    readonly sent: ClientMsg[] = [];

    constructor() {
      FakeSocket.all.push(this);
    }
    send(text: string): void {
      this.sent.push(JSON.parse(text) as ClientMsg);
    }
    close(): void {
      this.closes++;
      this.readyState = FakeSocket.CLOSED;
    }
    open(): void {
      this.readyState = FakeSocket.OPEN;
      this.onopen?.();
    }
    say(m: Partial<ServerMsg> & { type: ServerMsg['type'] }): void {
      this.onmessage?.({ data: JSON.stringify(m) });
    }
    /** The other end went away. */
    gone(code = 1006): void {
      this.readyState = FakeSocket.CLOSED;
      this.onclose?.({ code });
    }
  }

  let now = 0;
  /** A session in the middle of its race, and the socket it is on. */
  const racing = (): { s: Session; ws: FakeSocket; told: Told } => {
    const told = new Told();
    const s = new Session('ws://relay', told, () => now);
    s.open({ type: 'quick' });
    const ws = FakeSocket.all[0];
    ws.open();
    ws.say({ type: 'lobby', code: '123456' });
    ws.say({ type: 'start', key: 'k' });
    return { s, ws, told };
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('location', { search: '' });
    vi.stubGlobal('WebSocket', FakeSocket);
    FakeSocket.all = [];
    now = 0;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each(REASONS)('closes once the relay says the race is over (%s), and tells nobody it ended', (reason) => {
    const { s, ws, told } = racing();
    const heard: string[] = [];
    told.onMsg = (m) => {
      heard.push(m.type);
    };
    ws.say({ type: 'over', reason, tick: 900 });
    expect(heard).toEqual(['over']);
    expect(ws.closes).toBe(1);
    expect(s.live).toBe(false);
    // the frames go on until the results are up, and the relay's own goodbye may come late
    now = 3_000;
    s.watch();
    ws.gone();
    vi.advanceTimersByTime(70_000);
    expect(ws.closes).toBe(1);
    expect(told.said).toEqual([]);
    expect(FakeSocket.all).toHaveLength(1);
  });

  it('has nothing left to leave once the race is over', () => {
    const { s, ws, told } = racing();
    ws.say({ type: 'over', reason: 'finish', tick: 900 });
    s.leave();
    expect(ws.sent).toEqual([{ type: 'quick' }]);
    expect(told.said).toEqual([]);
  });

  it('leaves in the middle of a race by saying so, then closing, and tells nobody', () => {
    const { s, ws, told } = racing();
    s.leave();
    expect(ws.sent).toEqual([{ type: 'quick' }, { type: 'leave' }]);
    expect(ws.closes).toBe(1);
    vi.advanceTimersByTime(70_000);
    expect(told.said).toEqual([]);
    expect(FakeSocket.all).toHaveLength(1);
  });

  it('comes back for its seat when the socket drops in the middle of a race', () => {
    const { s, ws, told } = racing();
    s.last = () => 42;
    ws.gone();
    vi.advanceTimersByTime(250);
    expect(FakeSocket.all).toHaveLength(2);
    const again = FakeSocket.all[1];
    again.open();
    expect(again.sent).toEqual([{ type: 'resume', code: '123456', key: 'k', last: 42 }]);
    again.say({ type: 'resync' });
    expect(told.said).toEqual(['reconnecting', 'back']);
    again.say({ type: 'over', reason: 'finish', tick: 900 });
    expect(again.closes).toBe(1);
  });
});

describe('a session on the relay itself', () => {
  const dirs: string[] = [];
  const stops: (() => Promise<unknown>)[] = [];
  afterEach(async () => {
    vi.unstubAllGlobals();
    for (const stop of stops.splice(0)) await stop();
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('races nine times running from one address, on a relay that takes eight sockets', async () => {
    vi.stubGlobal('location', { search: '' });
    const dir = mkdtempSync(join(tmpdir(), 'session-'));
    dirs.push(dir);
    const server = collector({ dir, relay: { lobbyMs: 5_000, batchMs: 5 } });
    stops.push(() => new Promise((done) => server.close(done)));
    await new Promise<void>((up) => server.listen(0, '127.0.0.1', up));
    const url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}`;

    /** One race, alone in a room, over at its first pulse: what the relay said, or why the session gave up. */
    const race = (): Promise<string> =>
      new Promise((done) => {
        const told = new Told();
        const s = new Session(url, told);
        told.end = (why) => done(`end ${why}`);
        told.onMsg = (m) => {
          if (m.type === 'lobby') s.send({ type: 'go' });
          if (m.type === 'frames') s.send({ type: 'done', tick: 1, h: '00000001' });
          if (m.type === 'over') done(m.reason);
        };
        s.open({ type: 'create' });
      });
    const got: string[] = [];
    for (let i = 0; i < 9; i++) got.push(await race());
    expect(got).toEqual(Array<string>(9).fill('finish'));
  });
});
