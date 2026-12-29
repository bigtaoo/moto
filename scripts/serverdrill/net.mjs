// What the drill's four parts share (§3.3.269): a server to start, stop and kill, requests from made-up addresses, raw
// bytes, players in a room, and the list of what was found. Everything stays on 127.0.0.1.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { connect as tcp, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Bot } from '../../server/mpBot.ts';
import { SIM_VERSION } from '../../server/verify.gen.ts';

export const TOKEN = 'drill';
/** The heap node gives itself in a container of 128 MB (a quarter of it, twice on 64 bits); here it would take gigabytes
 *  before it cleared up, and the memory read would be this machine's and not the box's. */
const BOX = ['--max-old-space-size=64', '--max-semi-space-size=1'];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const mb = (n) => Math.round(n / 1048576);
/** The value `q` of the way up the list. */
export const at = (list, q) =>
  [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))] ?? 0;

export async function until(what, ms = 30_000) {
  const end = Date.now() + ms;
  while (!what()) {
    if (Date.now() > end) return false;
    await sleep(10);
  }
  return true;
}

const freePort = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

/** One part's findings: each a line, and whether it holds. */
export class Findings {
  list = [];
  constructor(part) {
    this.part = part;
  }
  check(what, ok, said = '') {
    this.list.push({ part: this.part, what, ok: !!ok, said: String(said) });
  }
  note(what, said) {
    this.list.push({ part: this.part, what, ok: null, said: String(said) });
  }
}

export class Server {
  dir = mkdtempSync(join(tmpdir(), 'drill-'));
  log = '';
  exit = null;
  waiting = new Map();
  ids = 0;

  /** `opts`: the collector's options, where the real ones take too long; `env`: more of the environment. */
  constructor({ opts = null, env = {} } = {}) {
    this.opts = opts;
    this.env = env;
  }

  async start() {
    this.port ??= await freePort();
    this.exit = null;
    const env = { ...process.env, ...this.env, PORT: String(this.port), COLLECT_DIR: this.dir, EXPORT_TOKEN: TOKEN };
    delete env.NODE_OPTIONS;
    if (this.opts) env.DRILL_OPTS = JSON.stringify(this.opts);
    const host = fileURLToPath(new URL('./host.mjs', import.meta.url));
    this.child = spawn(process.execPath, [...BOX, '--expose-gc', '--disable-warning=ExperimentalWarning', host], {
      env,
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    for (const s of ['stdout', 'stderr']) this.child[s].on('data', (d) => (this.log += d));
    this.gone = new Promise((done) =>
      this.child.on('exit', (code, sig) => {
        this.exit = code ?? sig;
        for (const ok of this.waiting.values()) ok(null);
        this.waiting.clear();
        done(this.exit);
      }),
    );
    this.child.on('error', () => {});
    this.child.on('message', (m) => {
      this.waiting.get(m.id)?.(m);
      this.waiting.delete(m.id);
    });
    const up = await until(() => this.exit !== null || /collector (up|on)/.test(this.log.slice(this.from ?? 0)));
    if (!up || this.exit !== null) throw new Error(`the server did not start: ${this.log}`);
    await sleep(200); // its parts load after it listens
    return this;
  }

  get alive() {
    return this.exit === null;
  }

  ask(m = {}) {
    if (!this.alive) return Promise.resolve(null);
    const id = ++this.ids;
    return new Promise((ok) => {
      this.waiting.set(id, ok);
      this.child.send({ ...m, id }, () => {}); // one that just died is told by its exit
    });
  }

  /** The stop Compose asks for; how long it took, in ms. */
  async stop() {
    const t = Date.now();
    this.from = this.log.length;
    if (this.alive) void this.ask({ stop: true });
    await Promise.race([this.gone, sleep(9_000)]);
    if (this.alive) await this.kill();
    return Date.now() - t;
  }

  async kill() {
    this.from = this.log.length;
    this.child.kill('SIGKILL');
    await this.gone;
  }

  async done() {
    if (this.alive) await this.stop();
    rmSync(this.dir, { recursive: true, force: true });
  }

  async http(
    path,
    { body, addr = '192.0.2.1', headers = {}, method = body === undefined ? 'GET' : 'POST', ms = 30_000 } = {},
  ) {
    const t = performance.now();
    try {
      const r = await fetch(`http://127.0.0.1:${this.port}${path}`, {
        method,
        body: typeof body === 'object' ? JSON.stringify(body) : body,
        headers: { 'content-type': 'text/plain', 'cf-connecting-ip': addr, 'cf-ipcountry': 'DE', ...headers },
        signal: AbortSignal.timeout(ms),
      });
      const text = await r.text();
      return { status: r.status, text, ms: performance.now() - t };
    } catch (e) {
      return { status: 0, text: String(e.cause?.code ?? e.name), ms: performance.now() - t };
    }
  }

  /** Bytes as they are, a list of them with waits (numbers, ms) between; what came back until it closed or `ms`. */
  raw(bytes, { ms = 3_000 } = {}) {
    return new Promise((done) => {
      const t = Date.now();
      let got = Buffer.alloc(0);
      let error = '';
      const s = tcp(this.port, '127.0.0.1');
      const end = (closed) => {
        clearTimeout(timer);
        s.destroy();
        done({ got: got.toString('latin1'), bytes: got, closed, error, ms: Date.now() - t });
      };
      const timer = setTimeout(() => end(false), ms);
      s.on('data', (d) => (got = Buffer.concat([got, d])));
      s.on('error', (e) => (error = e.code));
      s.on('close', () => end(true));
      s.on('connect', async () => {
        for (const b of [bytes].flat()) {
          if (typeof b === 'number') await sleep(b);
          else if (s.writable) s.write(b);
        }
      });
    });
  }

  /** A player's socket. Never throws: a refused one has `open` false. */
  socket(bot = new Bot(), addr = '192.0.2.1', v = SIM_VERSION) {
    return new Promise((ok) => {
      const ws = new WebSocket(`ws://127.0.0.1:${this.port}/ws?v=${v}`, { headers: { 'cf-connecting-ip': addr } });
      const c = { ws, bot, open: false, code: 0, frames: [] };
      c.closed = new Promise((done) =>
        ws.addEventListener('close', (e) => {
          c.code = e.code;
          c.open = false;
          done(e.code);
          ok(c);
        }),
      );
      bot.send = (msg) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
      };
      ws.addEventListener('message', (e) => {
        const m = JSON.parse(String(e.data));
        if (m.type === 'frames') c.frames.push([m.to, performance.now()]);
        bot.receive(m);
      });
      ws.addEventListener('open', () => {
        c.open = true;
        ok(c);
      });
      ws.addEventListener('error', () => {});
    });
  }

  /** People from `addrs` in one room, racing. */
  async room(addrs, { endAt = 450, every = 1 } = {}) {
    const all = await Promise.all(addrs.map((a) => this.socket(new Bot({ endAt, every }), a)));
    const [host, ...rest] = all;
    host.bot.send({ type: 'create' });
    await until(() => host.bot.code);
    for (const c of rest) c.bot.send({ type: 'join', code: host.bot.code });
    await until(() => host.bot.last('lobby')?.tags.length === all.length, 10_000);
    host.bot.send({ type: 'go' });
    await until(() => all.every((c) => c.bot.start), 10_000);
    return all;
  }
}

/** Whether everybody in the room saw it finish, with one state. */
export const finished = (room) =>
  room.every((c) => c.bot.over?.reason === 'finish') && new Set(room.map((c) => c.bot.hash)).size === 1;

/** How much longer than its 33 ms each frame of this client was in coming, in ms. A stall moves the whole race on by as
 *  much (the relay does not pay it back in a burst), so it is told by the gap and not by the frames after it. */
export const lateness = (c) => c.frames.slice(1).map(([, t], i) => Math.max(0, t - c.frames[i][1] - 1000 / 30));

/** A client's frame, masked. */
export function frame(op, body, { bare = false, fin = true, len } = {}) {
  const b = Buffer.from(body);
  const n = len ?? b.length;
  const head = n < 126 ? Buffer.from([0, n]) : n < 65536 ? Buffer.from([0, 126, n >> 8, n & 255]) : Buffer.alloc(10);
  if (n >= 65536) {
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(n), 2);
  }
  head[0] = (fin ? 0x80 : 0) | op;
  if (bare) return Buffer.concat([head, b]);
  head[1] |= 0x80;
  const mask = [7, 1, 9, 4];
  return Buffer.concat([head, Buffer.from(mask), b.map((x, i) => x ^ mask[i & 3])]);
}

export const upgrade = (path = `/ws?v=${SIM_VERSION}`, addr = '192.0.2.1') =>
  `GET ${path} HTTP/1.1\r\nhost: x\r\ncf-connecting-ip: ${addr}\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-version: 13\r\nsec-websocket-key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`;

/** The close code of the last close frame in what a socket sent back, or 0. */
export function closeCode({ bytes }) {
  let i = bytes.indexOf('\r\n\r\n') + 4;
  let code = 0;
  while (i + 2 <= bytes.length) {
    const n = bytes[i + 1] === 126 ? bytes.readUInt16BE(i + 2) : bytes[i + 1];
    const from = i + (bytes[i + 1] === 126 ? 4 : 2);
    if ((bytes[i] & 15) === 8 && n >= 2) code = bytes.readUInt16BE(from);
    i = from + n;
  }
  return code;
}

/** Playgama's verify endpoint, played by us: `answer(res, data)` says how. */
export async function upstream(answer) {
  const { createServer: web } = await import('node:http');
  const up = { answer, asked: 0 };
  up.server = web((req, res) => {
    let text = '';
    req.on('data', (d) => (text += d));
    req.on('end', () => {
      up.asked++;
      up.answer(res, JSON.parse(text).data);
    });
  });
  await new Promise((ok) => up.server.listen(0, '127.0.0.1', ok));
  up.url = `http://127.0.0.1:${up.server.address().port}/verify`;
  up.close = () => {
    up.server.closeAllConnections();
    up.server.close();
  };
  return up;
}

export const good = (res, data) => {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ success: true, orderId: data.orderId }));
};
/** A purchase as the game sends one. */
export const buy = (who, order, id = 'cash_pack_small') => ({
  p: 'playgama',
  id,
  who,
  d: { orderId: order, jwt: `jwt-${order}` },
});
/** A batch as the game sends one; `n` events. */
export const batch = (sid, n, evs = 12) => ({
  sid,
  v: '0.0.69',
  n,
  t: Date.now(),
  evs: Array.from({ length: evs }, (_, i) => ({
    e: 'progression_completed',
    i: n * 100 + i,
    s: i,
    t: i,
    d: { level: i, cash: 1200 + i, bike: 'cruiser', falls: 3, place: 2, time: 61.25, takedowns: 4 },
  })),
});
