import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { connect as raw } from 'node:net';
import type { AddressInfo } from 'node:net';
import { Duplex } from 'node:stream';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collector, type Options } from './index.ts';
import { Bot, connect, FakeClock } from './mpBot.ts';
import { type Clock, realClock } from './mpClock.ts';
import { FRAMES_PER_BATCH } from './mpProtocol.ts';
import { WebSock } from './wsock.ts';

// The relay on a real port, through the collector, with Node's own WebSocket client (T15, §3.3.139).
// Timings are shrunk -- a 300 ms lobby, a 20 ms metronome -- so a whole race takes a second or two;
// rooms.test.ts runs them at full length on a fake clock.
//
// §3.3.264: nothing here races the machine. What a test needs to have happened first it waits for, however long that
// takes; where time itself matters (who sits down before the room opens, how long a client is away) the test holds it.

let dir = '';
let server: ReturnType<typeof collector> | null = null;
let base = '';

const FAST = { lobbyMs: 300, batchMs: 20, graceMs: 400 };

async function start(relay: Options['relay'] = FAST): Promise<void> {
  dir = mkdtempSync(join(tmpdir(), 'relay-'));
  server = collector({ dir, relay });
  await new Promise<void>((up) => server?.listen(0, '127.0.0.1', up));
  base = `127.0.0.1:${(server.address() as AddressInfo).port}`;
}

afterEach(async () => {
  const s = server;
  if (s) await new Promise((done) => s.close(done));
  server = null;
  rmSync(dir, { recursive: true, force: true });
});

/** Until it has happened. The limit is no measure of anything, only the end of a wait for what never comes, just
 *  inside the 30 s a test has on CI (vite.config.ts): the old 5 s were once shorter than the race waited for. */
const until = (what: () => boolean): Promise<unknown> => vi.waitUntil(what, { timeout: 25_000, interval: 5 });

/** The real clock, but a room whose time is up opens only once `ready`: its 300 ms were sometimes over before the
 *  second player had sat down. */
const opensWhen = (ready: Promise<unknown>): Clock => ({
  now: realClock.now,
  after: (ms, fn) => realClock.after(ms, ms === FAST.lobbyMs ? () => void ready.then(fn) : fn),
});

/** The status line an upgrade to `path` is answered with. */
function upgradeStatus(path: string, key = 'dGhlIHNhbXBsZSBub25jZQ=='): Promise<string> {
  return new Promise((resolve) => {
    const [host, port] = base.split(':');
    const s = raw(Number(port), host, () => {
      s.write(
        `GET ${path} HTTP/1.1\r\nhost: x\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-version: 13\r\nsec-websocket-key: ${key}\r\n\r\n`,
      );
    });
    s.once('data', (d) => {
      resolve(d.toString().split('\r\n')[0]);
      s.destroy();
    });
  });
}

describe('relay over real sockets', () => {
  it('two clients race a whole game through the collector', async () => {
    const [a, b] = [new Bot({ endAt: 150 }), new Bot({ endAt: 150 })];
    await start({ ...FAST, clock: opensWhen(until(() => a.last('lobby')?.tags.length === 2)) });
    const ca = await connect(`ws://${base}/ws?v=53`, a);
    const cb = await connect(`ws://${base}/ws?v=53`, b);
    a.send({ type: 'quick' });
    await until(() => a.code !== '');
    b.send({ type: 'quick' });
    await until(() => a.over !== undefined && b.over !== undefined);
    expect(a.over).toEqual({ type: 'over', reason: 'finish', tick: 150 });
    expect(b.over).toEqual(a.over);
    expect(a.hashes.get(150)).toBe(b.hashes.get(150));
    expect(b.start).toMatchObject({ seat: 1, humans: [0, 1], fpb: FRAMES_PER_BATCH, batchMs: 20, hashEvery: 150 });
    // The sockets stay open after a race, for the next one.
    a.send({ type: 'list' });
    await until(() => a.last('rooms') !== undefined);
    ca.ws.close();
    cb.ws.close();
  });

  it('a client that drops comes back on a new socket and agrees', async () => {
    const clock = new FakeClock();
    await start({ ...FAST, graceMs: 5_000, clock });
    const [a, b] = [new Bot({ endAt: 300 }), new Bot({ endAt: 300 })];
    await connect(`ws://${base}/ws?v=53`, a);
    const cb = await connect(`ws://${base}/ws?v=53`, b);
    a.send({ type: 'create' });
    await until(() => a.code !== '');
    b.send({ type: 'join', code: a.code });
    await until(() => a.last('lobby')?.tags.length === 2);
    clock.advance(FAST.lobbyMs);
    /** One beat of the relay's, and everybody who is on has it. */
    const beat = async (...on: Bot[]): Promise<void> => {
      clock.advance(FAST.batchMs);
      const { tick } = on[0];
      await until(() => on.every((x) => x.tick > tick));
    };
    while (b.tick < 60) await beat(a, b);
    cb.ws.close();
    await until(() => a.last('seat')?.state === 'off');
    // the race goes on without it for ten beats
    for (let i = 0; i < 10; i++) await beat(a);
    expect(b.tick).toBe(60);
    const key = b.start?.key ?? '';
    await connect(`ws://${base}/ws?v=53`, b);
    b.send({ type: 'resume', code: a.code, key, last: b.tick });
    await until(() => b.tick === 70);
    while (b.tick < 300) await beat(a, b);
    await until(() => a.over !== undefined && b.over !== undefined);
    expect(a.last('seat')?.state).toBe('back');
    expect(b.over).toMatchObject({ reason: 'finish', tick: 300 });
    expect(b.hash).toBe(a.hash);
  });

  it('turns away a socket without a version, and rooms of another version', async () => {
    await start();
    expect(await upgradeStatus('/ws')).toBe('HTTP/1.1 400 Bad Request');
    expect(await upgradeStatus('/ws?v=abc')).toBe('HTTP/1.1 400 Bad Request');
    expect(await upgradeStatus('/elsewhere?v=53')).toBe('HTTP/1.1 404 Not Found');
    expect(await upgradeStatus('/ws?v=53', 'short')).toBe('HTTP/1.1 400 Bad Request');
    expect(await upgradeStatus('/ws?v=53')).toBe('HTTP/1.1 101 Switching Protocols');
    const [now, old] = [new Bot(), new Bot()];
    await connect(`ws://${base}/ws?v=53`, now);
    await connect(`ws://${base}/ws?v=52`, old);
    now.send({ type: 'create' });
    await until(() => now.code !== '');
    old.send({ type: 'join', code: now.code });
    await until(() => old.last('error') !== undefined);
    expect(old.last('error')?.code).toBe('version');
  });

  it('answers junk with bad, and cuts off a socket that floods', async () => {
    await start({ ...FAST, msgPerSec: 5 });
    const bot = new Bot();
    const c = await connect(`ws://${base}/ws?v=53`, bot);
    c.ws.send('{"type":"nuke"}');
    await until(() => bot.last('error') !== undefined);
    expect(bot.last('error')?.code).toBe('bad');
    for (let i = 0; i < 20; i++) c.ws.send('{"type":"list"}');
    expect(await c.closed).toBe(1008);
    expect(bot.last('error')?.code).toBe('rate');
  });

  it('limits the sockets one address holds open', async () => {
    await start({ ...FAST, perAddress: 2 });
    await connect(`ws://${base}/ws?v=53`, new Bot());
    await connect(`ws://${base}/ws?v=53`, new Bot());
    expect(await upgradeStatus('/ws?v=53')).toBe('HTTP/1.1 429 Too Many Requests');
  });

  it('closing the server closes every socket', async () => {
    await start();
    const c = await connect(`ws://${base}/ws?v=53`, new Bot());
    await new Promise((done) => server?.close(done));
    server = null;
    expect(await c.closed).toBe(1012);
  });

  it('an image without the relay refuses /ws and runs the rest', async () => {
    await start({ load: () => Promise.reject(new Error('no such file')) });
    expect(await upgradeStatus('/ws?v=53')).toBe('HTTP/1.1 503 Service Unavailable');
    const res = await fetch(`http://${base}/health`);
    expect(res.status).toBe(200);
  });
});

/** Open a socket by hand, send `frame` raw, and return the opcode and body of the first frame back. */
function rawFrame(frame: Buffer): Promise<{ op: number; body: Buffer }> {
  return new Promise((resolve) => {
    const [host, port] = base.split(':');
    let got = Buffer.alloc(0);
    let upgraded = false;
    const s = raw(Number(port), host, () => {
      s.write(
        'GET /ws?v=53 HTTP/1.1\r\nhost: x\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-version: 13\r\nsec-websocket-key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n',
      );
    });
    s.on('data', (d: Buffer) => {
      got = Buffer.concat([got, d]);
      if (!upgraded) {
        const end = got.indexOf('\r\n\r\n');
        if (end < 0) return;
        upgraded = true;
        got = got.subarray(end + 4);
        s.write(frame);
      }
      if (got.length >= 2 && got.length >= 2 + (got[1] & 0x7f)) {
        resolve({ op: got[0] & 0x0f, body: got.subarray(2, 2 + (got[1] & 0x7f)) });
        s.destroy();
      }
    });
  });
}

/** A client frame: FIN set unless `more`, masked unless `bare`. */
function clientFrame(op: number, body: Buffer, { more = false, bare = false } = {}): Buffer {
  const n = body.length;
  const len = n < 126 ? Buffer.from([n]) : Buffer.from([126, n >> 8, n & 255]);
  const head = Buffer.from([(more ? 0 : 0x80) | op]);
  if (bare) return Buffer.concat([head, len, body]);
  len[0] |= 0x80;
  const mask = Buffer.from([1, 2, 3, 4]);
  return Buffer.concat([head, len, mask, Buffer.from(body.map((b, i) => b ^ mask[i & 3]))]);
}

describe('wsock framing', () => {
  const closeCode = (r: { op: number; body: Buffer }) => (r.op === 8 ? r.body.readUInt16BE(0) : -1);

  it('answers a ping with a pong carrying the same bytes', async () => {
    await start();
    expect(await rawFrame(clientFrame(9, Buffer.from('hi')))).toEqual({ op: 10, body: Buffer.from('hi') });
  });

  it.each([
    ['binary', clientFrame(2, Buffer.from('x')), 1003],
    ['unmasked', clientFrame(1, Buffer.from('{}'), { bare: true }), 1002],
    ['fragmented', clientFrame(1, Buffer.from('{}'), { more: true }), 1002],
    ['too long', clientFrame(1, Buffer.alloc(300, 32)), 1009],
    ['not UTF-8', clientFrame(1, Buffer.from([0xc3, 0x28])), 1007],
  ])('closes on a %s frame', async (_, frame, code) => {
    await start();
    expect(closeCode(await rawFrame(frame))).toBe(code);
  });
});

describe('what the drill broke (§3.3.269)', () => {
  it.each([
    ['//', '404 Not Found'],
    ['http://', '400 Bad Request'],
  ])('refuses an upgrade to %s, which once stopped the process', async (path, status) => {
    await start();
    expect(await upgradeStatus(path)).toBe(`HTTP/1.1 ${status}`);
    expect((await fetch(`http://${base}/health`)).status).toBe(200);
  });

  it('cuts off a flood of pings like a flood of messages', async () => {
    await start();
    const pings = Buffer.concat(Array.from({ length: 5_000 }, () => clientFrame(9, Buffer.alloc(0))));
    const got = await new Promise<Buffer>((resolve) => {
      let all = Buffer.alloc(0);
      const [host, port] = base.split(':');
      const s = raw(Number(port), host, () => {
        s.write(
          'GET /ws?v=53 HTTP/1.1\r\nhost: x\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-version: 13\r\nsec-websocket-key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n',
        );
      });
      s.once('data', () => s.write(pings));
      s.on('data', (d: Buffer) => {
        all = Buffer.concat([all, d]);
      });
      s.on('error', () => {});
      s.on('close', () => resolve(all));
    });
    expect(got.subarray(-4)).toEqual(Buffer.from([0x88, 2, 1008 >> 8, 1008 & 255]));
  });

  it('gives a slow line time for one long resync, and still cuts off a client that reads nothing', () => {
    const stuck = new Duplex({ read() {}, write() {} }); // takes the first bytes and never comes back for more
    const ws = new WebSock(stuck, Buffer.alloc(0), 256);
    ws.send('x'.repeat(2 << 20));
    for (let i = 0; i < 100; i++) ws.send('{"type":"frames"}');
    expect(ws.open).toBe(true);
    for (let i = 0; i < 3; i++) ws.send('x'.repeat(1 << 20));
    expect(ws.open).toBe(false);
  });
});
