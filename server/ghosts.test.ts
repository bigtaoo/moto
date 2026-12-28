import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rideDaily } from '../scripts/dailyRide.ts';
import { verifyDaily } from '../src/ghostVerify.ts';
import { SIM_VERSION } from '../src/sim/config.ts';
import { collector, type Options } from './index.ts';

// T12 (§3.3.132): the ghost board on a real port, as index.test.ts does the collector. The runs are a bot's
// daily races, kept the way the game keeps them (scripts/dailyRide.ts), so "the server scores what the game
// scored" is checked on the game's own numbers.

const DAY = 20801; // 2026-12-14
const NOON = DAY * 86_400_000 + 12 * 3_600_000;
const run = rideDaily(DAY);
const worse = rideDaily(DAY, 0.3);

let dir: string;
let base: string;
let server: ReturnType<typeof collector>;

async function start(options: Partial<Options> = {}): Promise<void> {
  server = collector({ dir, ...options, ghosts: { now: () => NOON, perAddr: 100, perMin: 100, ...options.ghosts } });
  await new Promise<void>((up) => server.listen(0, '127.0.0.1', up));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function restart(options: Partial<Options>): Promise<void> {
  await new Promise((done) => server.close(done));
  await start(options);
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ghosts-'));
  await start();
});

afterEach(async () => {
  await new Promise((done) => server.close(done));
  rmSync(dir, { recursive: true, force: true });
});

const send = (g: unknown, uid = 'abc123', extra: Record<string, string> = {}): Promise<Response> =>
  fetch(`${base}/g`, {
    method: 'POST',
    body: JSON.stringify({ uid, g }),
    headers: { 'content-type': 'text/plain', ...extra },
  });
const fetchGhost = (q = `v=${SIM_VERSION}&day=${DAY}&near=0`): Promise<Response> => fetch(`${base}/g?${q}`);
const board = () => join(dir, 'ghosts', `v${SIM_VERSION}`, '2026-12-14.json');

describe('the ghost board (T12)', () => {
  it('keeps an honest run and hands it back with the score the game gave it, and no id', async () => {
    expect(run.s).toBeGreaterThan(0);
    const r = await send(run);
    expect(r.status).toBe(201);
    const got = await fetchGhost();
    expect(got.status).toBe(200);
    expect(got.headers.get('access-control-allow-origin')).toBe('*');
    const text = await got.text();
    expect(text).not.toContain('abc123');
    const { s, g } = JSON.parse(text);
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['g', 's']);
    expect(s).toBe(run.s);
    // the client replays what it was handed to the same number
    const v = verifyDaily(g, DAY);
    expect(v.ok && v.score).toBe(run.s);
  });

  it('turns forged runs down and writes nothing', async () => {
    const o = run.o;
    const cases: [unknown, number, string][] = [
      [{ ...run, s: run.s + 50 }, 422, 'score'],
      [{ ...run, o: { ...o, seed: o.seed + 1 } }, 422, 'road'],
      [{ ...run, o: { ...o, upgrades: { top: 30, steer: 30, hp: 30 } } }, 422, 'road'],
      [{ ...run, v: SIM_VERSION - 1 }, 422, 'version'],
      [{ ...run, h: '00000000' }, 422, 'hash'],
      [{ ...run, end: run.end + 60 }, 422, 'early'],
      [{ ...run, d: 7 }, 400, 'junk'],
    ];
    for (const [g, status, why] of cases) {
      const r = await send(g);
      expect([r.status, (await r.text()).trim()]).toEqual([status, why]);
    }
    for (const [uid, body] of [
      ['Bob Smith', run],
      ['', run],
      ['abc', null],
      ['abc', 'string'],
    ] as const) {
      expect((await send(body, uid)).status).toBe(400);
    }
    const junk = await fetch(`${base}/g`, { method: 'POST', body: '{nope' });
    expect(junk.status).toBe(400);
    expect(existsSync(board())).toBe(false);
    expect((await fetchGhost()).status).toBe(204);
  });

  it('turns an oversized ghost down, unread past the cap', async () => {
    const big = await fetch(`${base}/g`, { method: 'POST', body: 'x'.repeat(20_000) });
    expect(big.status).toBe(413);
    const fat = await send({ ...run, pad: 'x'.repeat(16_000) });
    expect(fat.status).toBe(413);
    const over = await send({ ...run, pad: 'x'.repeat(16_000 - JSON.stringify(run).length) });
    expect([over.status, (await over.text()).trim()]).toEqual([400, 'junk']);
    expect(existsSync(board())).toBe(false);
  });

  it('keeps one run a player, the best, and skips the replay of one that would not place', async () => {
    expect((await send(worse, 'p1')).status).toBe(201);
    expect((await send(run, 'p1')).status).toBe(201);
    const again = await send(worse, 'p1');
    expect([again.status, (await again.text()).trim()]).toEqual([200, 'not top']);
    expect((await send(worse, 'p2')).status).toBe(201);
    const kept = JSON.parse(readFileSync(board(), 'utf8')) as { uid: string; s: number }[];
    expect(kept.map((e) => [e.uid, e.s])).toEqual([
      ['p1', run.s],
      ['p2', worse.s],
    ]);
  });

  it('hands out the run just above the asker, else the top one', async () => {
    await send(run, 'p1');
    await send(worse, 'p2');
    const pick = async (near: number) =>
      (await (await fetchGhost(`v=${SIM_VERSION}&day=${DAY}&near=${near}`)).json()).s;
    expect(await pick(0)).toBe(worse.s);
    expect(await pick(worse.s)).toBe(run.s);
    expect(await pick(run.s + 1000)).toBe(run.s);
  });

  it('answers 204 for another build or a day it would not hold, 400 for no day', async () => {
    await send(run);
    expect((await fetchGhost(`v=${SIM_VERSION - 1}&day=${DAY}`)).status).toBe(204);
    expect((await fetchGhost(`v=${SIM_VERSION}&day=${DAY - 5}`)).status).toBe(204);
    expect((await fetchGhost(`v=${SIM_VERSION}&day=${DAY + 1}`)).status).toBe(204);
    expect((await fetchGhost(`v=${SIM_VERSION}&day=x`)).status).toBe(400);
  });

  it('holds replays to their own budget, per address and in all', async () => {
    await restart({ ghosts: { perAddr: 1 } });
    expect((await send(worse, 'p1', { 'cf-connecting-ip': '1.1.1.1' })).status).toBe(201);
    expect((await send(run, 'p2', { 'cf-connecting-ip': '1.1.1.1' })).status).toBe(429);
    expect((await send(run, 'p2', { 'cf-connecting-ip': '2.2.2.2' })).status).toBe(201);
    rmSync(join(dir, 'ghosts'), { recursive: true, force: true });
    await restart({ ghosts: { perMin: 1 } });
    expect((await send(worse, 'p1', { 'cf-connecting-ip': '3.3.3.3' })).status).toBe(201);
    expect((await send(run, 'p2', { 'cf-connecting-ip': '4.4.4.4' })).status).toBe(429);
    await restart({ maxReqs: 1 });
    expect((await send(run, 'p3', { 'cf-connecting-ip': '5.5.5.5' })).status).not.toBe(429);
    expect((await send(run, 'p4', { 'cf-connecting-ip': '5.5.5.5' })).status).toBe(429);
  });

  it('answers 503 on /g and runs the rest as before when the board cannot load', async () => {
    await restart({ ghosts: { load: () => Promise.reject(new Error('no ghosts.ts')) } });
    expect((await fetchGhost()).status).toBe(503);
    expect((await send(run)).status).toBe(503);
    expect((await fetch(`${base}/health`)).status).toBe(200);
    const batch = { sid: 'ab12cd34ef5', v: '0.0.42', n: 0, t: 1, evs: [{ e: 'load', i: 0, s: 1, t: 1 }] };
    expect((await fetch(`${base}/c`, { method: 'POST', body: JSON.stringify(batch) })).status).toBe(204);
  });
});

/** A port nobody is on, for a collector run as its own process. */
async function freePort(): Promise<number> {
  const s = createServer();
  await new Promise<void>((up) => s.listen(0, '127.0.0.1', up));
  const { port } = s.address() as AddressInfo;
  await new Promise((done) => s.close(done));
  return port;
}

describe('a box still on the Dockerfile from before T12', () => {
  it('starts with only the four old files, serves /c and /health, and says 503 on /g', async () => {
    const app = mkdtempSync(join(tmpdir(), 'old-box-'));
    const here = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
    for (const f of ['main.ts', 'index.ts', 'limits.ts', 'wire.ts']) copyFileSync(join(here, f), join(app, f));
    const port = await freePort();
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'main.ts'], {
      cwd: app,
      env: { ...process.env, PORT: String(port), COLLECT_DIR: join(app, 'data') },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    child.stdout.on('data', (b) => (log += b));
    child.stderr.on('data', (b) => (log += b));
    try {
      for (let i = 0; i < 100 && !log.includes('collector on'); i++) await new Promise((r) => setTimeout(r, 50));
      expect(log).toContain('collector on');
      const at = `http://127.0.0.1:${port}`;
      expect((await fetch(`${at}/health`)).status).toBe(200);
      expect((await fetch(`${at}/g?v=1&day=1`)).status).toBe(503);
      expect(log).toContain('no ghost board');
    } finally {
      const gone = new Promise((done) => child.once('exit', done));
      child.kill();
      await gone;
      rmSync(app, { recursive: true, force: true, maxRetries: 5 });
    }
  }, 15_000);
});

describe('many runs at once (§3.3.269)', () => {
  it('replays them one at a time, with room for everything else in between', async () => {
    const seen: string[] = [];
    await restart({
      ghosts: {
        verify: () => {
          seen.push('replay');
          for (const end = performance.now() + 20; performance.now() < end; );
          return { ok: false, why: 'score' };
        },
      },
    });
    const tick = setInterval(() => seen.push('tick'), 1);
    const all = await Promise.all(Array.from({ length: 10 }, (_, i) => send(run, `player${i}`)));
    clearInterval(tick);
    expect(all.map((r) => r.status)).toEqual(Array(10).fill(422));
    expect(seen.filter((s) => s === 'replay')).toHaveLength(10);
    expect(seen.some((s, i) => s === 'replay' && seen[i + 1] === 'replay')).toBe(false);
  });
});
