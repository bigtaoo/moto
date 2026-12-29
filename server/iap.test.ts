import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PACK_IDS } from '../src/paidGoods.ts';
import { PRODUCTS } from '../src/platformPay.ts';
import { IAP_BODY, SPENT } from './iap.ts';
import { collector, type Options } from './index.ts';

// P07 (§3.3.235): the purchase check on a real port, with a fake verify endpoint standing in for Playgama's:
// passes, refuses, never answers, is asked twice, is not configured. The real endpoint is never called here.

let dir: string;
let base: string;
let server: Server;
let playgama: Server;
let verifyUrl: string;
/** What the fake endpoint was sent, and how it answers. */
let asked: { platform: string; type: string; data: Record<string, unknown> }[];
let reply: (res: ServerResponse, data: Record<string, unknown>) => void;
let log: string[];

const json = (res: ServerResponse, v: unknown, status = 200): void => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(v));
};
const up = async (s: Server): Promise<string> => {
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
};
const down = (s: Server): Promise<unknown> =>
  new Promise((done) => {
    s.close(done);
    s.closeAllConnections();
  });

async function start(iap: Options['iap'] = {}): Promise<void> {
  server = collector({ dir, iap: { verifyUrl, perAddr: 100, perMin: 100, ...iap } });
  base = await up(server);
}
async function restart(iap?: Options['iap']): Promise<void> {
  await down(server);
  await start(iap);
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'iap-'));
  asked = [];
  log = [];
  for (const m of ['warn', 'error'] as const) vi.spyOn(console, m).mockImplementation((s) => void log.push(String(s)));
  reply = (res, data) => json(res, { success: true, orderId: data.orderId });
  playgama = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const v = JSON.parse(body);
      asked.push(v);
      reply(res, v.data);
    });
  });
  verifyUrl = `${await up(playgama)}/api/bridge/v1/verify`;
  await start();
});

afterEach(async () => {
  await down(server);
  await down(playgama);
  rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const PACK_ID = 'cash_pack_small';
const BUY = { id: PACK_ID, status: 'PAID', orderId: 'order-0001', jwt: 'head.body.signature-of-a-purchase' };
const post = (o: Record<string, unknown> = {}): Promise<Response> =>
  fetch(`${base}/iap`, {
    method: 'POST',
    body: JSON.stringify({ p: 'playgama', id: PACK_ID, who: 'player1', d: BUY, ...o }),
    headers: { 'content-type': 'text/plain', origin: 'https://playgama.com' },
  });
const verdict = async (o?: Record<string, unknown>): Promise<string> => {
  const r = await post(o);
  expect(r.status).toBe(200);
  return ((await r.json()) as { v: string }).v;
};
const claims = () => join(dir, 'iap', 'claims.ndjson');

describe('the purchase check (P07)', () => {
  it('knows the products the game sells, and which ones are spent', () => {
    expect(Object.keys(SPENT)).toEqual([...PRODUCTS]);
    expect(PRODUCTS.filter((id) => SPENT[id])).toEqual(PACK_IDS);
  });

  it('checks all three cash packs, each once, and no pack it does not know (P08)', async () => {
    for (const [i, id] of PACK_IDS.entries()) {
      const d = { ...BUY, id, orderId: `order-p08-${i}` };
      reply = (res) => json(res, { success: true, orderId: d.orderId, productId: id });
      expect(await verdict({ id, d })).toBe('ok');
      expect(await verdict({ id, d, who: 'player2' })).toBe('used');
    }
    expect((await post({ id: 'cash_pack_huge' })).status).toBe(400);
  });

  it('passes a purchase Playgama stands by, asked the way the Bridge docs say', async () => {
    const r = await post();
    expect(await r.json()).toEqual({ v: 'ok' });
    expect(r.headers.get('access-control-allow-origin')).toBe('https://playgama.com'); // the game reads this answer
    expect(asked).toEqual([{ platform: 'playgama', type: 'purchase', data: BUY }]);
  });

  it('refuses one Playgama refuses, whatever the status says', async () => {
    for (const status of [200, 400, 422]) {
      reply = (res) => json(res, { success: false, errorMessage: 'invalid signature' }, status);
      expect(await verdict()).toBe('bad');
    }
    expect(existsSync(claims())).toBe(false);
    expect(log.some((l) => l.includes('invalid signature'))).toBe(true);
  });

  it('refuses a receipt for another of our products, and lets a name it does not know pass', async () => {
    reply = (res) => json(res, { success: true, orderId: 'o1', productId: 'no_ads' });
    expect(await verdict({ id: 'starter_pack' })).toBe('bad');
    expect(await verdict({ id: 'no_ads' })).toBe('ok');
    reply = (res) => json(res, { success: true, orderId: 'o2', productId: '1234' });
    expect(await verdict()).toBe('ok');
  });

  it('calls silence and nonsense "late", never "bad"', async () => {
    await restart({ askMs: 150 });
    reply = () => {}; // never answers
    expect(await verdict()).toBe('late');
    reply = (res) => json(res, { success: false }, 500);
    expect(await verdict()).toBe('late');
    reply = (res) => json(res, { success: false }, 429);
    expect(await verdict()).toBe('late');
    reply = (res) => res.end('<html>down for maintenance</html>');
    expect(await verdict()).toBe('late');
    reply = (res) => json(res, { hello: 1 });
    expect(await verdict()).toBe('late');
    reply = (res) => json(res, { success: true }, 503);
    expect(await verdict()).toBe('late');
    reply = (res) => {
      res.writeHead(302, { location: '/elsewhere' });
      res.end();
    };
    expect(await verdict()).toBe('late');
    await down(playgama); // nobody there at all
    expect(await verdict()).toBe('late');
    playgama = createServer();
    await up(playgama);
    expect(existsSync(claims())).toBe(false);
  });

  it('gives a spent product to one player only, and still answers that one again', async () => {
    expect(await verdict()).toBe('ok');
    expect(await verdict()).toBe('ok'); // the first answer was lost on the way
    expect(await verdict({ who: 'player2' })).toBe('used');
    // the player's own copy of the order number says nothing: Playgama's does
    reply = (res) => json(res, { success: true, orderId: 'order-0001' });
    expect(await verdict({ who: 'player2', d: { ...BUY, orderId: 'order-9999', jwt: 'x' } })).toBe('used');
    // ...and without one the token does
    reply = (res) => json(res, { success: true });
    expect(await verdict({ who: 'player2', d: { ...BUY, orderId: 'order-9999' } })).toBe('used');
  });

  it('lets only one of two players through when both ask at once', async () => {
    const vs = await Promise.all([verdict(), verdict({ who: 'player2' })]);
    expect(vs.sort()).toEqual(['ok', 'used']);
  });

  it('gives a permanent product back on every device of the player', async () => {
    expect(await verdict({ id: 'no_ads' })).toBe('ok');
    expect(await verdict({ id: 'no_ads', who: 'player2' })).toBe('ok');
  });

  it('remembers the claims after a restart, past a line a crash cut short', async () => {
    expect(await verdict()).toBe('ok');
    const { appendFileSync } = await import('node:fs');
    appendFileSync(claims(), '{"o":["abc');
    await restart();
    expect(await verdict({ who: 'player2' })).toBe('used');
    expect(await verdict()).toBe('ok');
  });

  it('writes down hashes only, and logs nothing of the purchase, the id or the address', async () => {
    await verdict();
    await verdict({ who: 'player2' });
    reply = (res) => json(res, { success: false, errorMessage: `no order ${BUY.jwt} for you` });
    await verdict();
    const kept = readFileSync(claims(), 'utf8');
    expect(Object.keys(JSON.parse(kept.trim()))).toEqual(['o', 'w', 'id', 't']);
    for (const secret of [BUY.orderId, BUY.jwt, 'player1', 'player2', '127.0.0.1']) {
      expect(kept).not.toContain(secret);
      expect(log.join('\n')).not.toContain(secret);
    }
  });

  it('says "off" when the endpoint is not configured, in the log too, and never "ok"', async () => {
    vi.stubEnv('IAP_VERIFY_URL', '');
    await restart({ verifyUrl: undefined });
    expect(await verdict()).toBe('off');
    expect(asked).toEqual([]);
    expect(log.some((l) => l.includes('IAP_VERIFY_URL is not set'))).toBe(true);
  });

  it('reads the endpoint from IAP_VERIFY_URL', async () => {
    vi.stubEnv('IAP_VERIFY_URL', verifyUrl);
    await restart({ verifyUrl: undefined });
    expect(await verdict()).toBe('ok');
  });

  it('does not ask about a platform the endpoint does not know', async () => {
    expect(await verdict({ p: 'playgama_sandbox' })).toBe('other');
    expect(asked).toEqual([]);
  });

  it('turns junk and too much of it away', async () => {
    expect((await fetch(`${base}/iap`, { method: 'POST', body: 'nope' })).status).toBe(400);
    expect((await fetch(`${base}/iap`, { method: 'POST', body: 'null' })).status).toBe(400);
    for (const o of [
      { id: 'gold_bar' },
      { id: 'toString' },
      { who: 'a b' },
      { who: 7 },
      { d: 'x' },
      { d: [] },
      { p: 1 },
    ])
      expect((await post(o)).status).toBe(400);
    expect((await post({ d: { jwt: 'x'.repeat(IAP_BODY) } })).status).toBe(413);
    expect((await fetch(`${base}/iap`)).status).toBe(404);
    expect(asked).toEqual([]);
  });

  it('holds an address, and everyone together, to so many checks a minute', async () => {
    await restart({ perAddr: 2 });
    expect((await post()).status).toBe(200);
    expect((await post()).status).toBe(200);
    const r = await post();
    expect(r.status).toBe(429);
    expect(r.headers.get('retry-after')).toBe('60');
    await restart({ perMin: 1 });
    expect((await post()).status).toBe(200);
    expect((await post()).status).toBe(429);
    expect(asked).toHaveLength(3);
  });

  it('answers 500, not "ok", when the claim cannot be written down', async () => {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(dir, 'iap'), 'a file where the folder goes');
    expect((await post()).status).toBe(500);
    rmSync(join(dir, 'iap'));
    expect(await verdict({ who: 'player2' })).toBe('ok'); // and nobody holds it meanwhile
  });

  it('answers 503 on an image without iap.ts, and the rest runs on', async () => {
    await restart({ load: () => Promise.reject(new Error('no iap.ts')) });
    expect((await post()).status).toBe(503);
    expect((await fetch(`${base}/health`)).status).toBe(200);
  });
});

describe('what the drill broke (§3.3.269)', () => {
  it('still knows an order claimed right after half a line', async () => {
    mkdirSync(join(dir, 'iap'));
    writeFileSync(claims(), '{"o":["abc'); // what a full disk or a sudden death leaves
    expect(await verdict()).toBe('ok');
    await restart();
    expect(await verdict({ who: 'player2' })).toBe('used');
  });

  it('hears "late" from an answer without end, and does not hold it', async () => {
    let sent = 0;
    reply = (res) => {
      res.writeHead(200);
      const more = (): void => {
        while (!res.destroyed && sent < 64 << 20) {
          sent += 1 << 16;
          if (!res.write(Buffer.alloc(1 << 16, 32))) return;
        }
        res.end();
      };
      res.on('drain', more);
      more();
    };
    expect(await verdict()).toBe('late');
    expect(sent).toBeLessThan(16 << 20);
  });
});
