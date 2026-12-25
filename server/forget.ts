// P10: "delete my play records". POST /forget with `{uid}` takes one player's lines out of what the
// collector keeps: the ghost boards at once, the day files overnight.
//
// Who may ask. There is no login here, so the proof is the id itself: eleven random characters the game
// draws on the player's own device (src/collect.ts `randomId`), kept in their save and sent only to this
// server, which never hands one out (ghosts.ts answers with a run and a score, the relay with "Rider 4821").
// Whoever knows the id holds the save. The answer is the same 202 whether or not the id was ever seen, so
// asking tells nobody anything, and an address may ask only a few times an hour, so nobody goes guessing.
//
// Why overnight. A day's file is appended to by every batch of that day; the pass only rewrites days that
// are over. It runs once, a few minutes after midnight UTC and before the 03:20 backup copies the day away,
// for everybody who asked, so a flood of requests costs one read of the disk and not one each.
//
// What it does not reach, which the privacy page has to say: the copies the backup made of earlier days,
// which go after DX_BACKUP_DAYS (docker-compose.yml), and whatever was pulled off the box to be read
// (scripts/telemetry-pull.ts).
import { once } from 'node:events';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { addressOf, type Budget, readBody } from './limits.ts';

/** `{"uid":"..."}` and nothing else. */
const BODY = 200;
const UID = /^[a-z0-9]{8,40}$/;
/** Requests an address gets an hour. A player needs one. */
const PER_HOUR = 5;
const HOUR = 3_600_000;
/** Ids waiting for the night's pass. Each costs a line in a small file; past this the door is shut till then. */
const WAITING = 2000;
/** How often it looks whether a day has ended. */
const TICK_MS = 5 * 60_000;
const FILE = /^events-(\d{4}-\d{2}-\d{2})\.ndjson$/;

const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Asked for on `day` (UTC): done once that day's file is closed. */
interface Ask {
  uid: string;
  day: string;
}

export interface ForgetOptions {
  dir: string;
  budget: Budget;
  /** The ghost boards, when this image has them. */
  board: () => { forget(uids: ReadonlySet<string>): void } | null;
  perHour?: number;
  waiting?: number;
  now?: () => number;
}

export class Forget {
  private readonly o: Required<ForgetOptions>;
  private readonly journal: string;
  private asks: Ask[];
  private readonly seen = new Map<string, { n: number; until: number }>();
  private readonly timer: NodeJS.Timeout;
  private running: Promise<void> | null = null;

  constructor(o: ForgetOptions) {
    this.o = { perHour: PER_HOUR, waiting: WAITING, now: Date.now, ...o };
    mkdirSync(o.dir, { recursive: true });
    this.journal = join(o.dir, 'forget.json');
    this.asks = this.read();
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref();
  }

  close(): void {
    clearInterval(this.timer);
  }

  /** POST /forget. 202: taken, and whether there was anything to delete is not said. */
  async post(req: IncomingMessage, res: ServerResponse, head: Record<string, string>): Promise<void> {
    const addr = addressOf(req);
    const declared = Number(req.headers['content-length']);
    const now = this.o.now();
    if (!this.o.budget.take(addr, Number.isFinite(declared) ? declared : 0) || !this.takeHour(addr, now)) {
      return say(res, 429, 'slow down', { ...head, 'retry-after': '3600' });
    }
    const body = await readBody(req, BODY, (n) => this.o.budget.add(addr, n));
    if (body === null) return say(res, 413, 'too big', head);
    let uid: unknown;
    try {
      uid = (JSON.parse(body) as { uid?: unknown } | null)?.uid;
    } catch {
      return say(res, 400, 'junk', head);
    }
    if (typeof uid !== 'string' || !UID.test(uid)) return say(res, 400, 'junk', head);
    const day = dayOf(now);
    const rest = this.asks.filter((a) => a.uid !== uid);
    if (rest.length >= this.o.waiting) return say(res, 503, 'full', head);
    // on disk before the answer: a restart must not lose what a player was told is taken
    this.write([...rest, { uid, day }]);
    this.o.board()?.forget(new Set([uid]));
    say(res, 202, 'taken', head);
  }

  /** The pass over the days that are over, when somebody asked on one of them. One at a time. */
  tick(): Promise<void> {
    this.running ??= this.pass()
      .catch((e) => console.error(`forget: ${String(e)}`)) // kept in the journal: the next tick tries again
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }

  private async pass(): Promise<void> {
    const now = this.o.now();
    for (const [k, e] of this.seen) if (e.until <= now) this.seen.delete(k);
    const today = dayOf(now);
    const due = this.asks.filter((a) => a.day < today);
    if (!due.length) return;
    const uids = new Set(due.map((a) => a.uid));
    this.o.board()?.forget(uids);
    const files = readdirSync(this.o.dir).filter((n) => (FILE.exec(n)?.[1] ?? today) < today);
    // The batches a page sent before it had read its save carry its session's id alone (src/collect.ts), so
    // the sessions are found first and then everything of theirs.
    const sids = new Set<string>();
    const theirs = (b: Batch): boolean =>
      typeof b.uid === 'string' ? uids.has(b.uid) : typeof b.sid === 'string' && sids.has(b.sid);
    for (const name of files) {
      for await (const line of lines(join(this.o.dir, name))) {
        const b = batch(line);
        if (b.uid && uids.has(b.uid) && b.sid) sids.add(b.sid);
      }
    }
    let gone = 0;
    for (const name of files) gone += await this.rewrite(join(this.o.dir, name), theirs);
    this.write(this.asks.filter((a) => !due.includes(a)));
    console.log(`forget: ${due.length} request(s), ${gone} batch(es) deleted`);
  }

  /** `file` without the lines `drop` names, replaced whole; untouched when there are none. How many went. */
  private async rewrite(file: string, drop: (b: Batch) => boolean): Promise<number> {
    let gone = 0;
    for await (const line of lines(file)) if (drop(batch(line))) gone++;
    if (!gone) return 0;
    const tmp = `${file}.tmp`;
    try {
      const out = createWriteStream(tmp);
      const failed = once(out, 'error').then(([e]) => Promise.reject(e));
      failed.catch(() => {});
      for await (const line of lines(file)) {
        if (!drop(batch(line)) && !out.write(line)) await Promise.race([once(out, 'drain'), failed]);
      }
      out.end();
      await Promise.race([once(out, 'close'), failed]);
      // pruned for its age meanwhile (index.ts): it stays gone
      if (existsSync(file)) renameSync(tmp, file);
    } finally {
      rmSync(tmp, { force: true });
    }
    return gone;
  }

  private takeHour(addr: string, now: number): boolean {
    let e = this.seen.get(addr);
    if (!e || e.until <= now) {
      e = { n: 0, until: now + HOUR };
      this.seen.set(addr, e);
    }
    return ++e.n <= this.o.perHour;
  }

  private read(): Ask[] {
    if (!existsSync(this.journal)) return [];
    try {
      const v: unknown = JSON.parse(readFileSync(this.journal, 'utf8'));
      return Array.isArray(v) ? (v as Ask[]).filter((a) => UID.test(a?.uid) && typeof a.day === 'string') : [];
    } catch (e) {
      console.error(`forget: the journal cannot be read: ${String(e)}`);
      return [];
    }
  }

  private write(asks: Ask[]): void {
    const tmp = `${this.journal}.tmp`;
    writeFileSync(tmp, JSON.stringify(asks));
    renameSync(tmp, this.journal);
    this.asks = asks;
  }
}

interface Batch {
  uid?: string;
  sid?: string;
}

/** A stored line's ids; a line that is not one of ours has none, and so is never dropped. */
function batch(line: Buffer): Batch {
  try {
    return (JSON.parse(line.toString('utf8')) as Batch | null) ?? {};
  } catch {
    return {};
  }
}

/** The file line by line, each with its newline. Not `readline`: that also splits on U+2028, which JSON may hold. */
async function* lines(file: string): AsyncGenerator<Buffer> {
  let rest: Buffer[] = [];
  for await (const chunk of createReadStream(file) as AsyncIterable<Buffer>) {
    let from = 0;
    for (let at = chunk.indexOf(10); at >= 0; at = chunk.indexOf(10, from)) {
      yield Buffer.concat([...rest, chunk.subarray(from, at + 1)]);
      rest = [];
      from = at + 1;
    }
    if (from < chunk.length) rest.push(chunk.subarray(from));
  }
  if (rest.length) yield Buffer.concat(rest);
}

function say(res: ServerResponse, status: number, body: string, head: Record<string, string>): void {
  res.writeHead(status, { 'content-type': 'text/plain;charset=utf-8', ...head });
  res.end(`${body}\n`);
}
