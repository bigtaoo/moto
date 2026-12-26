import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
  appendFileSync,
} from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clean } from './errorLog.ts';
import { collector, type Options } from './index.ts';
import type { Digest, Status } from './ops.ts';
import { batch, dayBefore, sampleWeek } from './watch/sample.ts';

const TOKEN = 'test-token';
const DAY = '2026-12-24';
const NEXT = '2026-12-25';
const at = (hour: number): number => Date.parse(NEXT) + hour * 3_600_000;

let dir: string;
let base: string;
let now: number;
let server: ReturnType<typeof collector>;

async function start(options: Partial<Options> = {}): Promise<void> {
  server = collector({ dir, token: TOKEN, ...options, ops: { now: () => now, ...options.ops } });
  await new Promise<void>((up) => server.listen(0, '127.0.0.1', up));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
const stop = (): Promise<unknown> => new Promise((done) => server.close(done));
const read = (path: string, token = TOKEN): Promise<Response> =>
  fetch(base + path, { headers: { authorization: `Bearer ${token}` } });
const status = async (): Promise<Status> => (await (await read('/ops/status')).json()) as Status;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ops-'));
  now = at(12);
  await start();
});
afterEach(async () => {
  await stop();
  rmSync(dir, { recursive: true, force: true });
});

describe('who may ask', () => {
  it('answers 404 without the token, like /export', async () => {
    for (const path of ['/ops/status', `/ops/digest?day=${DAY}`, `/ops/backup?day=${DAY}`])
      expect((await read(path, 'wrong')).status, path).toBe(404);
  });

  it('answers 503 on an image from before P14, and collects as before', async () => {
    await stop();
    await start({ ops: { load: () => Promise.reject(new Error('Cannot find module ops.ts')) } });
    expect((await read('/ops/status')).status).toBe(503);
    expect((await read('/health')).status).toBe(200);
    const body = JSON.stringify({ sid: 'ab12cd34ef5', v: '1', n: 0, t: 1, evs: [{ e: 'load', i: 0, s: 1, t: 1 }] });
    expect((await fetch(`${base}/c`, { method: 'POST', body })).status).toBe(204);
  });

  it('takes only a day that is over', async () => {
    for (const day of ['', 'yesterday', NEXT, '2026-12-26', '../../etc'])
      for (const what of ['digest', 'backup']) expect((await read(`/ops/${what}?day=${day}`)).status, day).toBe(400);
  });
});

describe('the status', () => {
  it('says how many came and how many had something break, lately and in the week before', async () => {
    sampleWeek(dir, DAY);
    now = Date.parse(DAY) + 17 * 3_600_000;
    const s = await status();
    // from 11:00: eleven o'clock's player and the seven after; 7 only had a slow frame
    expect(s.recent).toMatchObject({ hours: 6, people: 8, hurt: 6 });
    expect(s.recent.top[0]).toBe("js_error: Cannot read properties of undefined (reading 'gear') ×3");
    expect(s.base).toEqual({ days: 7, people: 7 * 21, hurt: 7 });
    expect(s.writable).toBe(true);
    expect(s.disk.total).toBeGreaterThan(s.disk.free);
  });

  it('reads on from where it was, and looks back over midnight', async () => {
    now = at(1);
    const today = join(dir, `events-${NEXT}.ndjson`);
    writeFileSync(
      join(dir, `events-${DAY}.ndjson`),
      batch(DAY, 10, 'old') + batch(DAY, 23, 'late', [{ kind: 'js_error' }]),
    );
    writeFileSync(today, batch(NEXT, 0.5, 'a'));
    expect((await status()).recent).toMatchObject({ people: 2, hurt: 1 });
    // half a line, as a batch being written is seen; then its end
    const more = batch(NEXT, 0.9, 'b', [{ kind: 'frame_crash' }]);
    appendFileSync(today, more.slice(0, 40));
    expect((await status()).recent).toMatchObject({ people: 2, hurt: 1 });
    appendFileSync(today, more.slice(40));
    expect((await status()).recent).toMatchObject({ people: 3, hurt: 2 });
    // and nobody is counted twice for being read twice
    expect((await status()).recent).toMatchObject({ people: 3, hurt: 2 });
  });

  it('is not put off by a line that is no batch, and stops reading a flood', async () => {
    await stop();
    await start({ ops: { maxScan: 1 } });
    writeFileSync(join(dir, `events-${DAY}.ndjson`), `{"sid":\n[]\nnull\n${batch(DAY, 23, 'a')}`);
    expect(((await (await read(`/ops/digest?day=${DAY}`)).json()) as Digest).people).toBe(1);
    writeFileSync(join(dir, `events-${DAY}.ndjson`), batch(DAY, 23, 'a').repeat(12_000));
    expect(((await (await read(`/ops/digest?day=${DAY}`)).json()) as Digest).cut).toBe(true);
  });

  it('says so when the data folder takes nothing', async () => {
    rmSync(dir, { recursive: true });
    await stop();
    mkdirSync(dir);
    await start({ ops: { disk: () => ({ free: 1, total: 10 }) } });
    rmSync(dir, { recursive: true });
    expect(await status()).toMatchObject({ writable: false, disk: { free: 1, total: 10 } });
  });
});

describe('the words of an error', () => {
  it('lose every address, mail address, id and number', () => {
    expect(clean('player2xyz at https://evil.example/a?b=c', 80, ['player2xyz'])).toBe('… at [url]');
    expect(clean('mail tom@example.com or www.evil.example/x')).toBe('mail [mail] or [url]');
    expect(clean('chunk 9f8e7d6c5b4a failed after 250 ms')).toBe('chunk # failed after # ms');
    expect(clean('a\r\nBcc: x\u202Ey\u0000')).toBe('a Bcc: x y');
    expect(clean('x'.repeat(200))).toHaveLength(80);
    expect(clean({ toString: 1 })).toBe('');
  });

  it('do not trip over a name every object has', async () => {
    writeFileSync(join(dir, `events-${DAY}.ndjson`), batch(DAY, 1, 'a', [{ kind: 'save_write', what: 'constructor' }]));
    const d = (await (await read(`/ops/digest?day=${DAY}`)).json()) as Digest;
    expect(d.writes.save).toEqual({ people: 1, reports: 1 });
  });
});

/** On Windows git's own sh, when none is on the path. */
const GIT_SH = 'C:/Program Files/Git/usr/bin/sh.exe';
const SH = spawnSync('sh', ['-c', ':']).status === 0 || !existsSync(GIT_SH) ? 'sh' : GIT_SH;
const sh = (args: string[], cwd: string) =>
  spawnSync(
    SH,
    args.map((a) => a.replace(/\\/g, '/')),
    { cwd, encoding: 'utf8' },
  );
const RESTORE = join(dirname(fileURLToPath(import.meta.url)), 'restore.sh');

describe('the backup and its restore', () => {
  let away: string;
  beforeEach(() => {
    away = mkdtempSync(join(tmpdir(), 'ops away-')); // with a space, as a folder on a desk may have
    sampleWeek(dir, DAY);
  });
  afterEach(() => rmSync(away, { recursive: true, force: true }));

  async function pack(day: string): Promise<void> {
    const r = await read(`/ops/backup?day=${day}`);
    const bytes = Buffer.from(await r.arrayBuffer());
    expect(bytes.length).toBe(Number(r.headers.get('x-size')));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(r.headers.get('x-sha256'));
    writeFileSync(join(away, `${day}.tar.gz`), bytes);
  }
  const all = (): string[] => [0, 1, 2].map((n) => dayBefore(DAY, n));
  const restore = (to: string, days: string[]) => sh([RESTORE, to, ...days.map((d) => `${d}.tar.gz`)], away);

  it('brings back every file byte for byte into an empty folder', async () => {
    for (const d of all()) await pack(d);
    const r = restore('data', all());
    expect(r.stderr).toBe('');
    expect(r.stdout).toContain('restored 5 file(s)');
    for (const f of [...all().map((d) => `events-${d}.ndjson`), 'config.json', `ghosts/v58/${DAY}.json`])
      expect(readFileSync(join(away, 'data', f)).equals(readFileSync(join(dir, f))), f).toBe(true);
    // twice changes nothing
    expect(restore('data', all())).toMatchObject({ status: 0 });
  });

  it('takes the boards from the newest archive, and replaces nothing that is there', async () => {
    const older = dayBefore(DAY, 1);
    await pack(older);
    writeFileSync(join(dir, 'config.json'), '{"off":["mp"]}');
    await pack(DAY);
    expect(restore('data', [older, DAY]).status).toBe(0);
    expect(readFileSync(join(away, 'data', 'config.json'), 'utf8')).toBe('{"off":["mp"]}');
    writeFileSync(join(away, 'data', `events-${DAY}.ndjson`), 'short\n');
    const again = restore('data', [older, DAY]);
    expect(again.status).toBe(3);
    expect(again.stderr).toContain(`events-${DAY}.ndjson`);
    expect(readFileSync(join(away, 'data', `events-${DAY}.ndjson`), 'utf8')).toBe('short\n');
  });

  it('restores nothing at all from a damaged archive', async () => {
    await pack(DAY);
    const file = join(away, `${DAY}.tar.gz`);
    writeFileSync(file, readFileSync(file).subarray(0, 300));
    expect(restore('data', [DAY]).status).toBe(1);
    expect(existsSync(join(away, 'data'))).toBe(false);
  });

  it('packs a day nobody came, for the boards', async () => {
    unlinkSync(join(dir, `events-${DAY}.ndjson`));
    await pack(DAY);
    expect(restore('data', [DAY]).stdout).toContain('restored 2 file(s)');
  });
});
