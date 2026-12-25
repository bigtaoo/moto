import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Forget } from './forget.ts';
import { GhostBoard } from './ghosts.ts';
import { collector } from './index.ts';
import { Budget } from './limits.ts';

// Real files and, for the door, a real server, as in index.test.ts: what is promised here is what is on the disk.

const ME = 'abcdefgh123';
const YOU = 'zyxwvuts987';
const DAY = 86_400_000;
const NOON = Date.parse('2026-12-25T12:00:00Z');

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forget-'));
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

const file = (day: string): string => join(dir, `events-${day}.ndjson`);
const line = (sid: string, uid?: string, more: object = {}): string => `${JSON.stringify({ sid, uid, ...more })}\n`;
const journal = (): string => readFileSync(join(dir, 'forget.json'), 'utf8');

/** The class on a clock of the test's own, asked over a real socket. */
async function desk(over: { perHour?: number; waiting?: number } = {}) {
  const clock = { now: NOON };
  const budget = new Budget();
  const board = new GhostBoard({ dir, budget, now: () => clock.now });
  const f = new Forget({ dir, budget, board: () => board, now: () => clock.now, ...over });
  const { createServer } = await import('node:http');
  const server = createServer((req, res) => void f.post(req, res, {}));
  await new Promise<void>((up) => server.listen(0, '127.0.0.1', up));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const ask = async (body: string, from = '10.0.0.1'): Promise<number> =>
    (await fetch(at, { method: 'POST', body, headers: { 'cf-connecting-ip': from } })).status;
  const close = async (): Promise<void> => {
    f.close();
    await new Promise((done) => server.close(done));
  };
  return { f, board, clock, ask, close };
}
const uid = (id: string): string => JSON.stringify({ uid: id });

describe('what is deleted', () => {
  it('takes a player out of every closed day, their sessions from before the save was read too', async () => {
    writeFileSync(file('2026-11-01'), line('s1') + line('s1', ME) + line('s2', YOU));
    writeFileSync(file('2026-12-25'), line('s3') + line('s4') + line('s3', ME) + line('s4', YOU));
    const d = await desk();
    expect(await d.ask(uid(ME))).toBe(202);
    await d.f.tick();
    // the day is still being written to: nothing is touched, and the promise is on disk
    expect(readFileSync(file('2026-11-01'), 'utf8')).toContain(ME);
    expect(journal()).toContain(ME);

    d.clock.now += DAY;
    writeFileSync(file('2026-12-26'), line('s5', YOU));
    await d.f.tick();
    expect(readFileSync(file('2026-11-01'), 'utf8')).toBe(line('s2', YOU));
    expect(readFileSync(file('2026-12-25'), 'utf8')).toBe(line('s4') + line('s4', YOU));
    expect(readFileSync(file('2026-12-26'), 'utf8')).toBe(line('s5', YOU));
    expect(journal()).toBe('[]'); // the id itself is forgotten last
    await d.close();
  });

  it('leaves a file nobody asked about, and every byte of the lines that stay, as they were', async () => {
    const odd = `${JSON.stringify({ sid: 's9', uid: YOU, evs: ['a\u2028b\rc é'] })}\nnot json\n{"uid":"${ME.slice(1)}"}\n`;
    writeFileSync(file('2026-12-24'), odd + line('s1', ME) + odd.trimEnd());
    writeFileSync(file('2026-12-23'), odd);
    const d = await desk();
    await d.ask(uid(ME));
    d.clock.now += DAY;
    await d.f.tick();
    expect(readFileSync(file('2026-12-24'), 'utf8')).toBe(odd + odd.trimEnd());
    expect(readFileSync(file('2026-12-23'), 'utf8')).toBe(odd);
    expect(existsSync(`${file('2026-12-24')}.tmp`)).toBe(false);
    await d.close();
  });

  it('reads a day longer than one chunk of the disk', async () => {
    const rows = Array.from({ length: 3000 }, (_, i) => line(`s${i}`, i % 3 ? YOU : ME, { pad: 'x'.repeat(100) }));
    writeFileSync(file('2026-12-24'), rows.join(''));
    const d = await desk();
    await d.ask(uid(ME));
    d.clock.now += DAY;
    await d.f.tick();
    expect(readFileSync(file('2026-12-24'), 'utf8')).toBe(rows.filter((_, i) => i % 3).join(''));
    await d.close();
  });

  it('takes their run off the ghost boards at once, an older version of the game included', async () => {
    const old = join(dir, 'ghosts', 'v1');
    mkdirSync(old, { recursive: true });
    const at = join(old, '2026-12-25.json');
    writeFileSync(
      at,
      JSON.stringify(
        [
          { uid: ME, s: 9 },
          { uid: YOU, s: 5 },
        ].map((e) => ({ ...e, g: {}, t: 1 })),
      ),
    );
    const d = await desk();
    await d.ask(uid(ME));
    expect(JSON.parse(readFileSync(at, 'utf8'))).toEqual([{ uid: YOU, s: 5, g: {}, t: 1 }]);
    await d.close();
  });

  it('keeps the promise over a restart, and says no id in the log', async () => {
    const said: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...a) => void said.push(a.join(' ')));
    writeFileSync(file('2026-12-24'), line('s1', ME));
    const d = await desk();
    await d.ask(uid(ME));
    await d.close();
    const e = await desk();
    e.clock.now += DAY;
    await e.f.tick();
    expect(readFileSync(file('2026-12-24'), 'utf8')).toBe('');
    expect(said).toEqual(['forget: 1 request(s), 1 batch(es) deleted']);
    await e.close();
  });
});

describe('who may ask', () => {
  it('answers a known id and an unknown one the same', async () => {
    writeFileSync(file('2026-12-24'), line('s1', ME));
    const d = await desk();
    expect([await d.ask(uid(ME)), await d.ask(uid(YOU))]).toEqual([202, 202]);
    await d.close();
  });

  it('refuses what is not an id, and never takes a pattern or a list for one', async () => {
    const d = await desk({ perHour: 99 });
    for (const bad of ['', '{}', 'null', uid('a'), uid('.*'), uid('ABCDEFGH123'), '{"uid":["abcdefgh123"]}'])
      expect(await d.ask(bad), bad).toBe(400);
    expect(await d.ask(uid('a'.repeat(300)))).toBe(413);
    expect(existsSync(join(dir, 'forget.json'))).toBe(false);
    await d.close();
  });

  it('lets an address ask a few times an hour', async () => {
    const d = await desk({ perHour: 2 });
    expect(await d.ask(uid(ME))).toBe(202);
    expect(await d.ask(uid(YOU))).toBe(202);
    expect(await d.ask(uid('guess000001'))).toBe(429);
    expect(await d.ask(uid('guess000001'), '10.0.0.2')).toBe(202);
    d.clock.now += 3_600_001;
    expect(await d.ask(uid('guess000002'))).toBe(202);
    await d.close();
  });

  it('holds so many and no more; asking twice is one', async () => {
    const d = await desk({ waiting: 1 });
    expect([await d.ask(uid(ME)), await d.ask(uid(ME)), await d.ask(uid(YOU))]).toEqual([202, 202, 503]);
    expect(JSON.parse(journal())).toHaveLength(1);
    await d.close();
  });
});

it('is a door of the collector, open to the page of any portal', async () => {
  const server = collector({ dir });
  await new Promise<void>((up) => server.listen(0, '127.0.0.1', up));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}/forget`;
  const headers = { 'content-type': 'text/plain', origin: 'https://playgama.com' };
  const res = await fetch(at, { method: 'POST', body: uid(ME), headers });
  expect([res.status, res.headers.get('access-control-allow-origin')]).toEqual([202, 'https://playgama.com']);
  expect((await fetch(at)).status).toBe(404);
  await new Promise((done) => server.close(done));
});
