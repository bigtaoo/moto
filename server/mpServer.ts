// The real-time multiplayer relay at /ws (T15). index.ts hands it every HTTP upgrade; this file decides
// who may open a socket, turns each socket into a `Peer` for the rooms, and keeps the sockets alive.
//
// Limits, all in memory like limits.ts's Budget and never written down: sockets opened per address per
// minute (the Budget itself, with its own cap), sockets open per address at once, sockets open in all,
// and messages per socket per second. A client sends an input only when it changes and a hash every
// five seconds, so a few dozen a second is a page in a loop, not a player. Addresses are counted while
// their sockets are open and forgotten when they close; names are never asked for.
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { type Peer, say } from './lobby.ts';
import { addressOf, Budget, targetOf } from './limits.ts';
import { type Clock, realClock } from './mpClock.ts';
import { CLIENT_MAX, parseClient, parseVersion } from './mpProtocol.ts';
import { type RoomOptions, RoomManager } from './roomManager.ts';
import { accept, refuse, type WebSock } from './wsock.ts';

export interface RelayOptions extends Omit<RoomOptions, 'clock'> {
  clock?: Clock;
  /** Sockets open in all. */
  maxSockets?: number;
  /** Sockets one address may hold open at once: a household, a school, a tab reloading. */
  perAddress?: number;
  /** Sockets one address may open in a minute. */
  opensPerMin?: number;
  /** Messages a socket may send per second, on average; twice that in a burst. */
  msgPerSec?: number;
  /** How often sockets are pinged; one silent for a whole period after a ping is cut off. */
  pingMs?: number;
}

/** Close codes the relay itself uses (4000-4999 are the application's). */
export const CLOSE_RATE = 1008;
export const CLOSE_SHUTDOWN = 1012;
/** Another socket resumed this one's seat. */
export const CLOSE_REPLACED = 4001;

export class Relay {
  readonly rooms: RoomManager;
  private readonly clock: Clock;
  private readonly socks = new Set<WebSock>();
  private readonly perAddr = new Map<string, number>();
  private readonly opens: Budget;
  private readonly heart: ReturnType<typeof setInterval>;
  private readonly maxSockets: number;
  private readonly perAddress: number;
  private readonly msgPerSec: number;

  constructor({
    clock = realClock,
    maxSockets = 2_000,
    perAddress = 8,
    opensPerMin = 30,
    msgPerSec = 40,
    pingMs = 15_000,
    ...rooms
  }: RelayOptions = {}) {
    this.clock = clock;
    this.maxSockets = maxSockets;
    this.perAddress = perAddress;
    this.msgPerSec = msgPerSec;
    this.opens = new Budget(opensPerMin);
    this.rooms = new RoomManager({ ...rooms, clock });
    this.heart = setInterval(() => {
      for (const ws of this.socks) ws.heartbeat();
      this.opens.sweep();
    }, pingMs);
    this.heart.unref();
  }

  get sockets(): number {
    return this.socks.size;
  }

  /** An HTTP upgrade on the collector's port: /ws?v=<SIM_VERSION> becomes a socket, anything else is refused. */
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    const url = targetOf(req);
    if (!url) return refuse(socket, 400, 'Bad Request');
    if (url.pathname !== '/ws') return refuse(socket, 404, 'Not Found');
    const v = parseVersion(url.searchParams.get('v'));
    if (v === null) return refuse(socket, 400, 'Bad Request');
    if (this.socks.size >= this.maxSockets) return refuse(socket, 503, 'Service Unavailable');
    const addr = addressOf(req);
    const held = this.perAddr.get(addr) ?? 0;
    if (held >= this.perAddress || !this.opens.take(addr, 0)) return refuse(socket, 429, 'Too Many Requests');
    const ws = accept(req, socket, head, CLIENT_MAX);
    if (!ws) return;
    this.socks.add(ws);
    this.perAddr.set(addr, held + 1);
    const peer: Peer = { v, send: (text) => ws.send(text), close: (code) => ws.close(code) };
    // A token bucket per socket: `msgPerSec` a second on average, twice that at once. A ping is answered, so it costs one too.
    const burst = this.msgPerSec * 2;
    let tokens = burst;
    let at = this.clock.now();
    const spend = (): boolean => {
      const now = this.clock.now();
      tokens = Math.min(burst, tokens + ((now - at) * this.msgPerSec) / 1000);
      at = now;
      if (tokens < 1) {
        ws.send(say({ type: 'error', code: 'rate' }));
        ws.close(CLOSE_RATE);
        return false;
      }
      tokens -= 1;
      return true;
    };
    ws.onPing = spend;
    ws.onText = (text) => {
      if (!spend()) return;
      const msg = parseClient(text);
      if (!msg) ws.send(say({ type: 'error', code: 'bad' }));
      else this.rooms.handle(peer, msg);
    };
    ws.onClose = () => {
      this.socks.delete(ws);
      const left = (this.perAddr.get(addr) ?? 1) - 1;
      if (left > 0) this.perAddr.set(addr, left);
      else this.perAddr.delete(addr);
      this.rooms.disconnect(peer);
    };
  }

  /** The server is going down: every race stops and every socket is told to come back later. */
  close(): void {
    clearInterval(this.heart);
    this.rooms.close();
    for (const ws of [...this.socks]) ws.close(CLOSE_SHUTDOWN);
  }
}
