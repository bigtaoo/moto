import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { connect as raw } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collector, type Options } from './index.ts';
import { Bot, connect } from './mpBot.ts';
import { FRAMES_PER_BATCH } from './mpProtocol.ts';

// The relay on a real port, through the collector, with Node's own WebSocket client (T15, §3.3.139).
// Timings are shrunk -- a 300 ms lobby, a 20 ms metronome -- so a whole race takes a second or two;
// rooms.test.ts runs them at full length on a fake clock.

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

const until = async (what: () => boolean, ms = 5_000): Promise<void> => {
  const end = Date.now() + ms;
  while (!what()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 5));
  }
};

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
    await start();
    const [a, b] = [new Bot({ endAt: 150 }), new Bot({ endAt: 150 })];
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
    await start({ ...FAST, graceMs: 5_000 });
    const [a, b] = [new Bot({ endAt: 300 }), new Bot({ endAt: 300 })];
    await connect(`ws://${base}/ws?v=53`, a);
    const cb = await connect(`ws://${base}/ws?v=53`, b);
    a.send({ type: 'create' });
    await until(() => a.code !== '');
    b.send({ type: 'join', code: a.code });
    await until(() => b.tick >= 60);
    cb.ws.close();
    await until(() => a.last('seat')?.state === 'off');
    await new Promise((r) => setTimeout(r, 200));
    const key = b.start?.key ?? '';
    await connect(`ws://${base}/ws?v=53`, b);
    b.send({ type: 'resume', code: a.code, key, last: b.tick });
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
});
