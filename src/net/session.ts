// T16 (§3.3.141): the connection to the relay (server/mpServer.ts), and keeping it. A race survives a drop:
// the relay holds the seat for 60 s (its GRACE), and a socket that comes back within that with the seat's
// key and the last tick it has is sent everything since (`resync`). Three closes are final and the race is
// given up on, with no retrying: 1012 the server is restarting, 4001 the seat was taken over by another
// tab, 1008 too many messages. A socket that went quiet (no pulse for STALE_MS while racing) is treated as
// dropped, since a dead network does not always close it.

import type { ClientMsg, ErrorCode, ServerMsg } from '../../server/mpProtocol';
import { SIM_VERSION } from '../sim/config';

/** The relay's own closes (server/mpServer.ts). */
export const CLOSE = { rate: 1008, shutdown: 1012, replaced: 4001 } as const;
/** How long the relay keeps a dropped seat (server/matchRoom.ts GRACE_MS). */
export const GRACE_MS = 60_000;
/** No pulse for this long in a race: the socket is dead, whatever it says. */
const STALE_MS = 2500;
/** Waits between tries to get back in, the last one repeating. */
const BACKOFF = [250, 500, 1000, 2000, 3000];

/** Why a session ended for good. */
export type EndWhy = 'deploy' | 'replaced' | 'rate' | 'lost' | ErrorCode;

export interface SessionHooks {
  msg(m: ServerMsg): void;
  /** Lost the socket; trying to get back (`racing`), or given up (`end`). */
  reconnecting(): void;
  back(): void;
  end(why: EndWhy): void;
}

export class Session {
  private ws: WebSocket | null = null;
  /** The race's room and seat key, once it starts: what a resume needs. */
  code = '';
  key = '';
  /** The last tick the live world has: a resume asks for everything after it. */
  last = (): number => 0;
  private racing = false;
  private done = false;
  private lostAt = -1;
  private tries = 0;
  private lastMsg = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  /** Dev (`__game.mpOutage`): no socket until this time. */
  private blockedTo = 0;

  constructor(
    private readonly url: string,
    private readonly hooks: SessionHooks,
    private readonly now = (): number => performance.now(),
  ) {}

  /** Connect and say `first` (quick, create or join). */
  open(first: ClientMsg): void {
    this.connect(first);
  }

  get live(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  send(m: ClientMsg): void {
    const ws = this.ws;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  }

  /** Called every frame: a race whose pulses stopped is a dropped one. */
  watch(): void {
    if (this.racing && this.live && this.now() - this.lastMsg > STALE_MS) this.drop();
  }

  /** Leave on purpose: the seat is given up at once. */
  leave(): void {
    if (this.done) return;
    this.send({ type: 'leave' });
    this.finish('lost', false);
  }

  /** Dev: cut the socket and keep it cut for `ms`, as a network outage would. */
  outage(ms: number): void {
    this.blockedTo = this.now() + ms;
    this.drop();
  }

  private connect(first: ClientMsg): void {
    clearTimeout(this.retry);
    if (this.done) return;
    const wait = this.blockedTo - this.now();
    if (wait > 0) {
      this.retry = setTimeout(() => this.connect(first), wait);
      return;
    }
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${this.url}/ws?v=${SIM_VERSION}`);
    } catch {
      return this.lost();
    }
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.lastMsg = this.now();
      ws.send(JSON.stringify(first));
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      this.lastMsg = this.now();
      let m: ServerMsg;
      try {
        m = JSON.parse(String(ev.data)) as ServerMsg;
      } catch {
        return;
      }
      if (m.type === 'start') {
        this.racing = true;
        this.key = m.key;
      }
      if (m.type === 'lobby') this.code = m.code;
      if (m.type === 'resync' && this.lostAt >= 0) {
        this.lostAt = -1;
        this.tries = 0;
        this.hooks.back();
      }
      if (m.type === 'over') this.done = true;
      if (m.type === 'error' && m.code !== 'rate' && m.code !== 'host' && m.code !== 'busy') this.finish(m.code);
      this.hooks.msg(m);
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws) return; // a socket already given up on
      this.ws = null;
      if (this.done) return;
      if (ev.code === CLOSE.shutdown) return this.finish('deploy');
      if (ev.code === CLOSE.replaced) return this.finish('replaced');
      if (ev.code === CLOSE.rate) return this.finish('rate');
      this.lost();
    };
  }

  /** Cut the socket from this side, to come back in. */
  private drop(): void {
    const ws = this.ws;
    if (!ws) return;
    this.ws = null;
    ws.onclose = ws.onmessage = ws.onopen = null;
    ws.close();
    this.lost();
  }

  /** The socket is gone: in a race, try to get the seat back within the grace; before one, give up. */
  private lost(): void {
    if (this.done) return;
    if (!this.racing) return this.finish('lost');
    if (this.lostAt < 0) {
      this.lostAt = this.now();
      this.hooks.reconnecting();
    }
    if (this.now() - this.lostAt > GRACE_MS) return this.finish('lost');
    const ms = BACKOFF[Math.min(this.tries++, BACKOFF.length - 1)];
    this.retry = setTimeout(
      () =>
        this.connect({
          type: 'resume',
          code: this.code,
          key: this.key,
          last: this.last(),
        }),
      ms,
    );
  }

  private finish(why: EndWhy, tell = true): void {
    if (this.done) return;
    this.done = true;
    clearTimeout(this.retry);
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onclose = ws.onmessage = ws.onopen = null;
      ws.close();
    }
    if (tell) this.hooks.end(why);
  }

  /** The race is over (the relay said so): close quietly. */
  close(): void {
    this.finish('lost', false);
  }
}
