// P14: what the watcher outside asks this box (server/watch/, a Cloudflare Worker on a one-minute cron).
// All of it is behind EXPORT_TOKEN, like /export, and none of it says who anybody is:
//
//   GET /ops/status          disk, and how many people came and how many had something break lately
//   GET /ops/digest?day=     one day's errors in numbers and words, for the daily mail
//   GET /ops/backup?day=     that day as a tar.gz: its event file, the ghost boards and config.json as they
//                            are now. Private: it holds the anonymous ids, so it goes to a private bucket only
//
// index.ts loads this file the way it loads ghosts.ts: on an image from before P14 it is not there, /ops/*
// answers 503 and the watcher falls back to /health.
import { createHash, randomUUID } from 'node:crypto';
import {
  createReadStream,
  createWriteStream,
  readdirSync,
  readFileSync,
  rmSync,
  statfsSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import type { ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { DayScan, type SavePart } from './errorLog.ts';

const MS_DAY = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** "Lately" for the error rate. 30-60 people come a day, so a shorter window holds too few to say a share of. */
const WINDOW_H = 6;
/** The ordinary days the window is held against. */
const BASE_DAYS = 7;
/** An error is new when none of this many days before had it. */
const KNOWN_DAYS = 14;
/** Errors listed in a digest. */
const TOP = 12;

export interface OpsOptions {
  dir: string;
  now?: () => number;
  /** Free and total bytes of the disk the data is on. */
  disk?: () => { free: number; total: number };
  /** Bytes of a day's file read at most (errorLog.ts). */
  maxScan?: number;
}

export interface Status {
  disk: { free: number; total: number };
  /** The data folder takes a file. */
  writable: boolean;
  recent: { hours: number; people: number; hurt: number; top: string[] };
  base: { days: number; people: number; hurt: number };
}

export interface DigestError {
  text: string;
  at?: string;
  stack?: string;
  people: number;
  reports: number;
  /** Not seen in the KNOWN_DAYS before this day. */
  fresh: boolean;
}

export interface Digest {
  day: string;
  people: number;
  /** People for whom something of ours broke, and people with any report at all, slow frames included. */
  hurt: number;
  reported: number;
  errors: DigestError[];
  /** Errors past the ones listed. */
  more: number;
  writes: Record<SavePart, { people: number; reports: number }>;
  /** The day's file was too big to read whole. */
  cut: boolean;
}

/** What is kept of a day that is over: its counts and which errors it had. */
interface Past {
  people: number;
  hurt: number;
  words: Set<string>;
}

const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const before = (day: string, n: number): string => dayOf(Date.parse(`${day}T00:00:00Z`) - n * MS_DAY);

export class Ops {
  private readonly dir: string;
  private readonly now: () => number;
  private readonly disk: () => { free: number; total: number };
  private readonly maxScan?: number;
  private live = new Map<string, DayScan>();
  private past = new Map<string, Past>();
  private turn: Promise<unknown> = Promise.resolve();
  private packing = false;

  constructor({ dir, now = Date.now, disk, maxScan }: OpsOptions) {
    this.dir = dir;
    this.now = now;
    this.maxScan = maxScan;
    this.disk =
      disk ??
      (() => {
        const { bavail, blocks, bsize } = statfsSync(dir);
        return { free: bavail * bsize, total: blocks * bsize };
      });
  }

  async handle(url: URL, res: ServerResponse): Promise<void> {
    const day = url.searchParams.get('day') ?? '';
    if (url.pathname === '/ops/status') return json(res, await this.status());
    if (url.pathname !== '/ops/digest' && url.pathname !== '/ops/backup') return text(res, 404, 'not found\n');
    // a day still being written would be archived half full, and its digest would change under the reader
    if (!DAY.test(day) || day >= dayOf(this.now())) return text(res, 400, 'day=YYYY-MM-DD, a day that is over\n');
    if (url.pathname === '/ops/digest') return json(res, await this.digest(day));
    return this.backup(day, res);
  }

  /** One reading of the files at a time: two at once would count the same lines twice. */
  private alone<T>(job: () => Promise<T>): Promise<T> {
    const run = this.turn.then(job);
    this.turn = run.catch(() => {});
    return run;
  }

  private scan(day: string): DayScan {
    return new DayScan(day, join(this.dir, `events-${day}.ndjson`), this.maxScan);
  }

  /** A day that may still grow, or did until a moment ago: kept whole and read on from where it was. */
  private async open(day: string): Promise<DayScan> {
    let s = this.live.get(day);
    if (!s) {
      s = this.scan(day);
      this.live.set(day, s);
    }
    return s.read();
  }

  /** A day that is over, read once. */
  private async closed(day: string): Promise<Past> {
    let p = this.past.get(day);
    if (!p) {
      const s = await this.scan(day).read();
      p = { people: s.seen.size, hurt: s.hurt.size, words: new Set(s.words.keys()) };
      this.past.set(day, p);
      const oldest = before(dayOf(this.now()), KNOWN_DAYS + 7);
      for (const d of this.past.keys()) if (d < oldest) this.past.delete(d);
    }
    return p;
  }

  status(): Promise<Status> {
    return this.alone(async () => {
      const now = this.now();
      const today = dayOf(now);
      const from = now - WINDOW_H * 3_600_000;
      for (const d of this.live.keys()) if (d < before(today, 1)) this.live.delete(d);
      const people = new Set<string>();
      const hurt = new Set<string>();
      const top = new Map<string, number>();
      // the window reaches into yesterday until it is six in the morning
      for (const day of new Set([dayOf(from), today])) {
        const s = await this.open(day);
        for (const [who, at] of s.seen) if (at >= from) people.add(who);
        const lately = new Set<string>();
        for (const [who, at] of s.hurt) if (at >= from) lately.add(who);
        for (const who of lately) hurt.add(who);
        for (const w of s.words.values()) {
          if (w.soft) continue;
          let n = 0;
          for (const who of w.people) if (lately.has(who)) n++;
          if (n) top.set(w.text, (top.get(w.text) ?? 0) + n);
        }
      }
      const base = { days: BASE_DAYS, people: 0, hurt: 0 };
      for (let i = 1; i <= BASE_DAYS; i++) {
        const p = await this.closed(before(today, i));
        base.people += p.people;
        base.hurt += p.hurt;
      }
      return {
        disk: this.disk(),
        writable: this.writable(),
        recent: {
          hours: WINDOW_H,
          people: people.size,
          hurt: hurt.size,
          top: [...top]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([t, n]) => `${t} ×${n}`),
        },
        base,
      };
    });
  }

  /** A server that runs but cannot write loses every batch, and /health only looks at how much room there is. */
  private writable(): boolean {
    const probe = join(this.dir, '.ops-probe');
    try {
      writeFileSync(probe, 'x');
      rmSync(probe);
      return true;
    } catch (e) {
      console.error(`ops: the data folder does not take a file: ${String(e)}`);
      return false;
    }
  }

  digest(day: string): Promise<Digest> {
    return this.alone(async () => {
      const s = await this.scan(day).read();
      const known = new Set<string>();
      for (let i = 1; i <= KNOWN_DAYS; i++) for (const w of (await this.closed(before(day, i))).words) known.add(w);
      const reported = new Set<string>();
      for (const w of s.words.values()) for (const who of w.people) reported.add(who);
      const errors = [...s.words.values()]
        .map((w): DigestError => {
          const at = { ...(w.at && { at: w.at }), ...(w.stack && { stack: w.stack }) };
          return { text: w.text, ...at, people: w.people.size, reports: w.reports, fresh: !known.has(w.text) };
        })
        // new ones first, then by how many people; by its words last, so the same day always reads the same
        .sort(
          (a, b) =>
            Number(b.fresh) - Number(a.fresh) ||
            b.people - a.people ||
            b.reports - a.reports ||
            (a.text < b.text ? -1 : 1),
        );
      const count = (p: SavePart) => ({ people: s.writes[p].people.size, reports: s.writes[p].reports });
      return {
        day,
        people: s.seen.size,
        hurt: s.hurt.size,
        reported: reported.size,
        errors: errors.slice(0, TOP),
        more: Math.max(0, errors.length - TOP),
        writes: { save: count('save'), bak: count('bak'), broken: count('broken') },
        cut: s.cut,
      };
    });
  }

  /** Packed to a temp file first: the receiver has to know its size and hash before the first byte. */
  private async backup(day: string, res: ServerResponse): Promise<void> {
    if (this.packing) return text(res, 429, 'one at a time\n');
    this.packing = true;
    const tmp = join(tmpdir(), `dx-backup-${randomUUID()}.tar.gz`);
    try {
      await pipeline(Readable.from(tar(this.dir, day)), createGzip(), createWriteStream(tmp));
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(tmp)) hash.update(chunk as Buffer);
      const size = statSync(tmp).size;
      // the work is done; a slow download, or one that never ends, holds up nobody else
      this.packing = false;
      res.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': size,
        // `no-transform`: these exact bytes have to arrive, or the hash does not match
        'cache-control': 'no-store, no-transform',
        'x-size': size,
        'x-sha256': hash.digest('hex'),
      });
      await pipeline(createReadStream(tmp), res);
    } finally {
      rmSync(tmp, { force: true });
      this.packing = false;
    }
  }
}

/** The day's archive, as plain ustar: restore.sh takes it apart with the tar every box has. */
async function* tar(dir: string, day: string): AsyncGenerator<Buffer> {
  const events = `events-${day}.ndjson`;
  const st = statSync(join(dir, events), { throwIfNoEntry: false });
  if (st) {
    yield header(events, st.size, st.mtimeMs);
    // a day that is over no longer grows, but the header has promised a size, so that much and no more
    if (st.size) for await (const c of createReadStream(join(dir, events), { end: st.size - 1 })) yield c as Buffer;
    yield pad(st.size);
  }
  for (const name of small(dir)) {
    // whole and at once: a board is replaced by a rename (ghosts.ts), so what is read is one board
    let body: Buffer;
    let at: number;
    try {
      body = readFileSync(join(dir, name));
      at = statSync(join(dir, name)).mtimeMs;
    } catch {
      continue; // its week was over between the listing and now
    }
    yield header(name, body.length, at);
    yield body;
    yield pad(body.length);
  }
  yield Buffer.alloc(1024);
}

/** The small files that go into every archive: config.json (P13) when there is one, and every ghost board. */
function small(dir: string): string[] {
  const out: string[] = [];
  if (statSync(join(dir, 'config.json'), { throwIfNoEntry: false })?.isFile()) out.push('config.json');
  try {
    for (const v of readdirSync(join(dir, 'ghosts')).sort()) {
      if (!/^v\d+$/.test(v)) continue;
      for (const f of readdirSync(join(dir, 'ghosts', v)).sort()) if (f.endsWith('.json')) out.push(`ghosts/${v}/${f}`);
    }
  } catch {
    // no board has been kept yet
  }
  return out;
}

const pad = (size: number): Buffer => Buffer.alloc((512 - (size % 512)) % 512);

function header(name: string, size: number, mtimeMs: number): Buffer {
  const h = Buffer.alloc(512);
  const oct = (n: number, len: number) =>
    `${Math.floor(n)
      .toString(8)
      .padStart(len - 1, '0')}\0`;
  h.write(name, 0, 100);
  h.write(oct(0o644, 8), 100);
  h.write(oct(1000, 8), 108); // the box's `deploy`, which is the image's `node`
  h.write(oct(1000, 8), 116);
  h.write(oct(size, 12), 124);
  h.write(oct(mtimeMs / 1000, 12), 136);
  h.write('        0', 148);
  h.write('ustar\x0000', 257, 'latin1');
  let sum = 0;
  for (const b of h) sum += b;
  h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return h;
}

function json(res: ServerResponse, body: unknown): void {
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function text(res: ServerResponse, status: number, body: string): void {
  res.writeHead(status, { 'content-type': 'text/plain;charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}
