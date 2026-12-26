import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { collector } from '../index.ts';
import { KEEP_DAYS, PAUSE, TIMEOUT, TRIES } from './rules.ts';
import { batch, dayBefore, sampleWeek } from './sample.ts';
import { Watch, type Env } from './worker.ts';

const MIN = 60_000;
const DAY = '2026-12-24';
const NEXT = '2026-12-25';
const TOKEN = 'test-token';

/** A real collector, a stand-in for the mail, the bucket and the clock, and the watcher between them. */
let dir: string;
let now: number;
let server: ReturnType<typeof collector> | null;
let base = 'http://127.0.0.1:9';
let mails: { at: number; from: string; to: string; subject: string; text: string }[];
let mailFails = false;
let bucket: Map<string, Buffer>;
let old = false;

async function start(): Promise<void> {
  const ops = { now: () => now, ...(old ? { load: () => Promise.reject(new Error('no ops.ts')) } : {}) };
  server = collector({ dir, token: TOKEN, ops, disk: () => ({ free: 60e9, total: 100e9 }) } as never);
  const port = Number(new URL(base).port);
  await new Promise<void>((up) => server?.listen(port === 9 ? 0 : port, '127.0.0.1', up));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
async function stop(): Promise<void> {
  server?.closeAllConnections();
  await new Promise((done) => server?.close(done));
  server = null;
}

const BACKUPS = {
  // two a page, so that the paging is walked
  list: async ({ cursor }: { prefix: string; cursor?: string }) => {
    const keys = [...bucket.keys()].sort().filter((k) => !cursor || k > cursor);
    const page = keys.slice(0, 2);
    return { objects: page.map((key) => ({ key })), truncated: keys.length > 2, cursor: page[page.length - 1] };
  },
  put: async (key: string, body: ReadableStream, { sha256 }: { sha256: string }) => {
    const bytes = Buffer.from(await new Response(body).arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error('hash mismatch');
    bucket.set(key, bytes);
  },
  delete: async (keys: string[]) => {
    for (const k of keys) bucket.delete(k);
  },
};

function watcher(over: Partial<Env> = {}): { tick(): Promise<unknown>; kept: Map<string, string> } {
  const kept = new Map<string, string>();
  const storage = {
    get: async <T>(k: string) => (kept.has(k) ? (JSON.parse(kept.get(k) as string) as T) : undefined),
    put: async (k: string, v: unknown) => void kept.set(k, JSON.stringify(v)),
  };
  const EMAIL = {
    send: async (m: { from: string; to: string; subject: string; text: string }) => {
      if (mailFails) throw new Error('no mail today');
      mails.push({ at: now, ...m });
    },
  };
  const env: Env = {
    SERVER: '',
    MAIL_FROM: 'watch@example.com',
    ZONE: 'Europe/Berlin',
    ALERT_TO: 'alerts@example.com\n', // as a pasted secret may end
    EXPORT_TOKEN: `${TOKEN}\n`,
    EMAIL,
    BACKUPS,
    ...over,
  };
  const clock = {
    now: () => now,
    sleep: async (ms: number) => {
      now += ms;
    },
  };
  const get = ((path: string, init: RequestInit) => fetch(`${base}${path}`, init)) as typeof fetch;
  // a new object each minute: Cloudflare may drop it from memory at any time, and only the storage is left
  return { kept, tick: () => new Watch({ storage }, env, clock, get).fetch() };
}

/** Minutes of the cron. */
async function run(w: { tick(): Promise<unknown> }, minutes: number): Promise<void> {
  for (let i = 0; i < minutes; i++) {
    const next = now + MIN;
    await w.tick();
    now = Math.max(next, now);
  }
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'watch-'));
  now = Date.parse(`${NEXT}T00:10:00Z`); // before the day's chores
  base = 'http://127.0.0.1:9';
  mails = [];
  bucket = new Map();
  mailFails = false;
  old = false;
  sampleWeek(dir, DAY);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await start();
});
afterEach(async () => {
  if (server) await stop();
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe('the server stops and comes back', () => {
  it('is one mail within five minutes, then one more', async () => {
    const w = watcher();
    await run(w, 3);
    expect(mails).toEqual([]);

    const stopped = now;
    await stop();
    await run(w, 20);
    expect(mails.map((m) => m.subject)).toEqual(['[Dummy Brawl] 服务器连不上']);
    expect(mails[0]).toMatchObject({ to: 'alerts@example.com', from: 'watch@example.com' });
    expect(mails[0].at - stopped).toBeLessThan(5 * MIN);

    const back = now;
    await start();
    await run(w, 20);
    expect(mails.map((m) => m.subject)).toEqual(['[Dummy Brawl] 服务器连不上', '[Dummy Brawl] 服务器恢复了']);
    expect(mails[1].at - back).toBeLessThan(5 * MIN);
    expect(mails[1].text).toMatch(/一共 \d+ 分钟，现在好了/);
  });

  it('is under five minutes at the very worst: just missed, and every try hangs to its end', () => {
    // each try asks twice, /ops/status and then /health
    expect(MIN + TRIES * 2 * TIMEOUT + (TRIES - 1) * PAUSE).toBeLessThan(5 * MIN - MIN);
  });

  it('is no mail when a deploy restarts it within a minute', async () => {
    const w = watcher();
    await stop();
    const tick = w.tick();
    await new Promise((r) => setTimeout(r, 0));
    await start();
    await tick;
    await run(w, 5);
    expect(mails).toEqual([]);
  });

  it('does not take a second mail when two minutes overlap', async () => {
    const w = watcher();
    await stop();
    const storage = { get: async () => undefined, put: async () => {} };
    let sent = 0;
    const env = { SERVER: '', MAIL_FROM: 'a', ALERT_TO: 'b', EMAIL: { send: async () => ++sent } } as unknown as Env;
    const gone = (() => Promise.reject(new Error('refused'))) as typeof fetch;
    const one = new Watch({ storage }, env, { now: () => now, sleep: async () => {} }, gone);
    await Promise.all([one.fetch(), one.fetch()]);
    expect(sent).toBe(1);
    expect(w.kept.size).toBe(0);
  });

  it('refuses to run when there is nobody to tell', async () => {
    await expect(watcher({ ALERT_TO: ' ' }).tick()).rejects.toThrow('ALERT_TO');
  });
});

it('tells of an error that spreads', async () => {
  const bad = [{ kind: 'js_error', msg: 'boom' }];
  writeFileSync(join(dir, `events-${NEXT}.ndjson`), ['a', 'b', 'c', 'd'].map((p) => batch(NEXT, 0.1, p, bad)).join(''));
  // half past midnight, when the six hours still hold yesterday evening's nobody
  await run(watcher(), 3);
  expect(mails.map((m) => m.subject)).toEqual(['[Dummy Brawl] 错误突然变多']);
  expect(mails[0].text).toContain('js_error: boom ×4 人');
});

describe('the day', () => {
  const morning = Date.parse(`${NEXT}T06:00:00Z`);

  it('mails one digest, and the sample week always reads the same', async () => {
    now = morning;
    await run(watcher(), 40);
    expect(mails).toHaveLength(1);
    expect(mails[0].subject).toBe('[Dummy Brawl] 12-24 摘要：新错误 5 种，2 人存档没写进');
    await expect(mails[0].text.replace(/磁盘剩.*/, '磁盘剩 …')).toMatchFileSnapshot('digest.sample.txt');
    // the sample's error carries an id, an address and a mail address
    expect(mails[0].text).not.toMatch(/player|sess\d|https?:|evil|tom@|9f8e/);
  });

  it('waits for a server that is down, then goes out without figures', async () => {
    now = morning;
    const w = watcher();
    await stop();
    await run(w, 60);
    expect(mails.map((m) => m.subject)).toEqual(['[Dummy Brawl] 服务器连不上']);
    now = Date.parse(`${NEXT}T10:00:00Z`);
    await run(w, 2);
    expect(mails[mails.length - 1]?.subject).toBe('[Dummy Brawl] 12-24 摘要：没有拿到数字');
    expect(mails[mails.length - 1]?.text).toContain('服务器连不上，从 12-25 07:');
  });

  it('tries again later when the mail does not go out', async () => {
    now = morning;
    mailFails = true;
    const w = watcher({ BACKUPS: undefined });
    await run(w, 15);
    mailFails = false;
    await run(w, 40);
    expect(mails).toHaveLength(1);
    expect(mails[0].text).toContain('异地备份：\n  没有开');
  });

  it('still watches a box without the update, and says what is missing', async () => {
    await stop();
    old = true;
    await start();
    now = morning;
    await run(watcher(), 15);
    expect(mails).toHaveLength(1);
    expect(mails[0].text).toContain('服务器还没装 P14 的更新');
  });
});

describe('the backup', () => {
  it('fills in every missing day, one a minute, and drops only what is too old', async () => {
    now = Date.parse(`${NEXT}T03:41:00Z`);
    const older = `day/${dayBefore(NEXT, KEEP_DAYS + 1)}.tar.gz`;
    const edge = `day/${dayBefore(NEXT, KEEP_DAYS)}.tar.gz`;
    for (const key of [older, edge, 'day/notes.txt']) bucket.set(key, Buffer.from('x'));
    const w = watcher();
    await run(w, 1);
    expect([...bucket.keys()].sort()).toEqual([edge, `day/${DAY}.tar.gz`, 'day/notes.txt'].sort());
    await run(w, 10);
    for (let n = 0; n < 8; n++) expect(bucket.has(`day/${dayBefore(DAY, n)}.tar.gz`), String(n)).toBe(true);
    // what arrived is what the box has
    const got = spawnSync('tar', ['xzOf', '-', `events-${DAY}.ndjson`], {
      input: bucket.get(`day/${DAY}.tar.gz`),
    }).stdout;
    expect(got.equals(readFileSync(join(dir, `events-${DAY}.ndjson`)))).toBe(true);
    const chores = JSON.parse(w.kept.get('chores') as string);
    expect(chores).toMatchObject({ backedUp: DAY, backup: { last: DAY, kept: 9, missing: 0 } });
  });

  it('says in the digest when it did not work', async () => {
    now = Date.parse(`${NEXT}T06:05:00Z`);
    await run(watcher({ BACKUPS: { ...BACKUPS, put: () => Promise.reject(new Error('bucket is gone')) } }), 10);
    expect(mails[0].text).toContain('上次没成：bucket is gone');
  });
});
