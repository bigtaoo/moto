// The smallest WebSocket server the relay needs (RFC 6455), written here because the collector's image
// has no node_modules and runs its .ts files as they are (server/README.md): adding `ws` would mean a
// package install in the Dockerfile and a lockfile on the box for some 200 lines of framing.
//
// What it does: the opening handshake, unfragmented text frames each way, ping/pong, close. What it
// refuses (closing the socket with the matching code): binary frames (1003), fragmented messages and
// unmasked client frames (1002), anything over `maxPayload` (1009), text that is not UTF-8 (1007). No
// extensions are offered, so compression never happens and the RSV bits must be zero. A client that
// stops reading is cut off once a megabyte is queued for it, rather than held in memory.
import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const KEY = /^[A-Za-z0-9+/]{22}==$/;
/** Queued for one client past this and it is not reading: drop it. A message sent on an idle line may be longer (a
 *  resync after minutes of a full race is) and does not count: a phone needs seconds for it, and frames follow. */
const MAX_QUEUED = 1024 * 1024;

const TEXT = 0x1;
const BINARY = 0x2;
const CLOSE = 0x8;
const PING = 0x9;
const PONG = 0xa;

const utf8 = new TextDecoder('utf-8', { fatal: true });

/** Answer a refused upgrade with a plain HTTP status, and hang up. */
export function refuse(socket: Duplex, status: number, why: string): void {
  if (socket.writable) socket.end(`HTTP/1.1 ${status} ${why}\r\nconnection: close\r\ncontent-length: 0\r\n\r\n`);
  socket.destroy();
}

/** Complete the handshake, or refuse it with 400. */
export function accept(req: IncomingMessage, socket: Duplex, head: Buffer, maxPayload: number): WebSock | null {
  const key = req.headers['sec-websocket-key'];
  const upgrade = req.headers.upgrade;
  if (
    req.method !== 'GET' ||
    typeof upgrade !== 'string' ||
    upgrade.toLowerCase() !== 'websocket' ||
    req.headers['sec-websocket-version'] !== '13' ||
    typeof key !== 'string' ||
    !KEY.test(key)
  ) {
    refuse(socket, 400, 'Bad Request');
    return null;
  }
  const answer = createHash('sha1')
    .update(key + GUID)
    .digest('base64');
  socket.write(
    `HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-accept: ${answer}\r\n\r\n`,
  );
  return new WebSock(socket, head, maxPayload);
}

export class WebSock {
  /** One whole text message from the client. */
  onText: (text: string) => void = () => {};
  /** A ping came in; false when it is one too many and the socket has been closed for it. */
  onPing: () => boolean = () => true;
  /** The socket is gone, whichever side ended it. Called once. */
  onClose: (code: number) => void = () => {};
  private readonly socket: Duplex;
  private readonly maxPayload: number;
  private buf: Buffer = Buffer.alloc(0);
  private closed = false;
  private alive = true;
  /** The length of the last message that found the line idle. */
  private long = 0;

  constructor(socket: Duplex, head: Buffer, maxPayload: number) {
    this.socket = socket;
    this.maxPayload = maxPayload;
    if ('setNoDelay' in socket && typeof socket.setNoDelay === 'function') socket.setNoDelay(true);
    socket.on('data', (c: Buffer) => this.read(c));
    socket.on('error', () => this.gone(1006));
    socket.on('close', () => this.gone(1006));
    if (head.length > 0) queueMicrotask(() => this.read(head));
  }

  get open(): boolean {
    return !this.closed;
  }

  send(text: string): void {
    this.frame(TEXT, Buffer.from(text, 'utf8'));
  }

  /** Say goodbye with `code` and hang up. */
  close(code: number): void {
    if (this.closed) return;
    const body = Buffer.alloc(2);
    body.writeUInt16BE(code);
    this.frame(CLOSE, body);
    this.gone(code);
    this.socket.end();
    setTimeout(() => this.socket.destroy(), 2_000).unref();
  }

  /**
   * Called by the server every keepalive period: a client that sent nothing (not even a pong) since the
   * last call is dead -- a phone that lost signal never closes its socket -- and is cut off.
   */
  heartbeat(): void {
    if (this.closed) return;
    if (!this.alive) {
      this.gone(1006);
      this.socket.destroy();
      return;
    }
    this.alive = false;
    this.frame(PING, Buffer.alloc(0));
  }

  private frame(op: number, payload: Buffer): void {
    if (this.closed || !this.socket.writable) return;
    if (this.socket.writableLength > MAX_QUEUED + this.long) {
      this.gone(1008);
      this.socket.destroy();
      return;
    }
    const n = payload.length;
    if (this.socket.writableLength === 0) this.long = n;
    const head = n < 126 ? Buffer.alloc(2) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
    head[0] = 0x80 | op;
    if (n < 126) head[1] = n;
    else if (n < 65536) {
      head[1] = 126;
      head.writeUInt16BE(n, 2);
    } else {
      head[1] = 127;
      head.writeBigUInt64BE(BigInt(n), 2);
    }
    this.socket.write(Buffer.concat([head, payload]));
  }

  private read(chunk: Buffer): void {
    if (this.closed) return;
    this.alive = true;
    this.buf = this.buf.length === 0 ? chunk : Buffer.concat([this.buf, chunk]);
    while (!this.closed) {
      const used = this.one();
      if (used === 0) break;
      this.buf = this.buf.subarray(used);
    }
  }

  /** Take one frame off the buffer; return the bytes it used, 0 while it is incomplete. */
  private one(): number {
    const b = this.buf;
    if (b.length < 2) return 0;
    const fin = (b[0] & 0x80) !== 0;
    const rsv = b[0] & 0x70;
    const op = b[0] & 0x0f;
    const masked = (b[1] & 0x80) !== 0;
    let n = b[1] & 0x7f;
    let at = 2;
    if (n === 126) {
      if (b.length < 4) return 0;
      n = b.readUInt16BE(2);
      at = 4;
    } else if (n === 127) {
      if (b.length < 10) return 0;
      const big = b.readBigUInt64BE(2);
      n = big > BigInt(this.maxPayload) ? this.maxPayload + 1 : Number(big);
      at = 10;
    }
    if (rsv !== 0 || !masked || !fin || op === 0) return this.fail(1002);
    if (op === BINARY) return this.fail(1003);
    if (op !== TEXT && op !== CLOSE && op !== PING && op !== PONG) return this.fail(1002);
    if (n > this.maxPayload || (op >= CLOSE && n > 125)) return this.fail(1009);
    if (b.length < at + 4 + n) return 0;
    const mask = b.subarray(at, at + 4);
    const payload = Buffer.from(b.subarray(at + 4, at + 4 + n));
    for (let i = 0; i < n; i++) payload[i] ^= mask[i & 3];
    if (op === TEXT) {
      let text: string;
      try {
        text = utf8.decode(payload);
      } catch {
        return this.fail(1007);
      }
      this.onText(text);
    } else if (op === PING) {
      if (this.onPing()) this.frame(PONG, payload);
    } else if (op === CLOSE) this.close(1000);
    return at + 4 + n;
  }

  private fail(code: number): number {
    this.close(code);
    return 0;
  }

  private gone(code: number): void {
    if (this.closed) return;
    this.closed = true;
    this.buf = Buffer.alloc(0);
    this.onClose(code);
  }
}
