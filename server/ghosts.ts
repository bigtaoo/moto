// T12 (§3.3.132): other players' daily runs, for the daily race to chase (src/netGhost.ts).
//
//   POST /g                  {uid, g}: a finished daily run's ghost (src/ghostCode.ts), sent by the game when
//                            it beats the player's own best of the day. Replayed here before it is kept.
//   GET  /g?v=&day=&near=    one of that day's best runs, as {s, g}: the lowest one scoring above `near`
//                            (the asking player's own best), else the day's top; 204 when there is none.
//
// What is kept: the inputs and the day's race options (the ghost), the score this server found by replaying
// them, and the anonymous id the game already sends with its telemetry (src/telemetry.ts), so one player
// holds one place on a day's board. No name, no address, no country. The id is never handed out: a fetch
// returns the score and the ghost and nothing else (docs/遥测事件.md says the same).
//
// A ghost is checked by the very code the game runs: verify.gen.ts is src/ghostVerify.ts and the sim, bundled
// by scripts/genVerify.mjs. It must be this build's SIM_VERSION, one day's race exactly, end on the tick it
// says, land on the hash it says and score what it says. Replays cost 30-70 ms of CPU each, so they have a
// budget of their own on top of the collector's (limits.ts), per address and for the whole server, and a run
// that would not make the board is turned away before it is replayed at all.
//
// Storage: COLLECT_DIR/ghosts/v{SIM_VERSION}/{YYYY-MM-DD}.json, the day's best KEEP runs, replaced whole on
// each change (written to a temp file and renamed, so a crash never leaves half a board). Days past
// KEEP_DAYS are deleted, whichever version they were for.
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { addressOf, Budget, readBody } from './limits.ts';
import { SIM_VERSION as SIM, verifyDaily } from './verify.gen.ts';

/** The longest ghost (src/ghostCheck.ts GHOST_MAX) and room for the id and the braces around it. */
export const GHOST_BODY = 16_000 + 200;
/** Runs kept per day. The fetch picks the one just above the asker, so a board of ten covers most players. */
const KEEP = 10;
/** Days a board is kept: the game only asks for today's, the rest is slack for a clock that is off. */
const KEEP_DAYS = 7;
/** Replays an address may ask for in a minute: a player finishes a daily run every two or three minutes. */
const PER_ADDR = 6;
/** Replays the server runs in a minute, all addresses together: at 70 ms each, a few seconds of CPU at most. */
const PER_MIN = 30;
const UID = /^[a-z0-9]{1,40}$/;
const FILE = /^(\d{4}-\d{2}-\d{2})\.json$/;
const MS_DAY = 86_400_000;

interface Entry {
  uid: string;
  /** The score this server found. */
  s: number;
  g: unknown;
  /** When it was kept: of two equal scores the earlier stays above. */
  t: number;
}

type Verdict = { ok: true; day: number; score: number; ghost: unknown } | { ok: false; why: string };
const replayed = verifyDaily as (g: unknown, day: number) => Verdict;

const dateOf = (day: number): string => new Date(day * MS_DAY).toISOString().slice(0, 10);

export interface GhostOptions {
  dir: string;
  /** The collector's own budget (index.ts): a ghost counts against it like a batch does. */
  budget: Budget;
  /** Overridable so a test can reach the caps without a minute's worth of replays. */
  perAddr?: number;
  perMin?: number;
  /** ...and the server's day, so a test can play a fixed day's ghost. */
  now?: () => number;
  /** ...and the replay itself, so a test can see when it runs. */
  verify?: (g: unknown, day: number) => Verdict;
}

export class GhostBoard {
  readonly sim: number = SIM;
  private readonly root: string;
  private readonly budget: Budget;
  private readonly replays: Budget;
  private readonly perMin: number;
  private readonly now: () => number;
  private readonly verify: (g: unknown, day: number) => Verdict;
  private line: Promise<unknown> = Promise.resolve();
  private minute = { until: 0, n: 0 };
  private prunedOn = -1;
  /** The boards read this run, by file: the file is the truth, this saves reading it on every fetch. */
  private readonly boards = new Map<string, Entry[]>();

  constructor({ dir, budget, perAddr = PER_ADDR, perMin = PER_MIN, now = Date.now, verify = replayed }: GhostOptions) {
    this.verify = verify;
    this.root = join(dir, 'ghosts');
    this.budget = budget;
    this.replays = new Budget(perAddr);
    this.perMin = perMin;
    this.now = now;
    // the directory is made by the first run kept, so a collector nobody sends a ghost to looks as it did
  }

  sweep(): void {
    this.replays.sweep(this.now());
  }

  /** P10: take these players' runs off every board kept, whatever version it was for (forget.ts). */
  forget(uids: ReadonlySet<string>): void {
    for (const file of this.files()) {
      const b = this.board(file);
      const left = b.filter((e) => !uids.has(e.uid));
      if (left.length < b.length) this.save(file, left);
    }
  }

  /** Every board on disk. */
  private files(): string[] {
    const ls = (dir: string): string[] => {
      try {
        return readdirSync(dir).map((n) => join(dir, n));
      } catch {
        return []; // nothing kept yet
      }
    };
    return ls(this.root)
      .flatMap(ls)
      .filter((f) => f.endsWith('.json'));
  }

  private fileFor(v: number, day: number): string {
    return join(this.root, `v${v}`, `${dateOf(day)}.json`);
  }

  private board(file: string): Entry[] {
    let b = this.boards.get(file);
    if (b) return b;
    try {
      const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
      b = Array.isArray(parsed) ? (parsed as Entry[]) : [];
    } catch {
      b = [];
    }
    this.boards.set(file, b);
    return b;
  }

  private save(file: string, b: Entry[]): void {
    mkdirSync(join(file, '..'), { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify(b));
    renameSync(tmp, file);
    this.boards.set(file, b);
  }

  /** Delete the boards from before the window, every version's, once per UTC day. */
  private prune(today: number): void {
    if (today === this.prunedOn) return;
    this.prunedOn = today;
    const cutoff = dateOf(today - KEEP_DAYS);
    let versions: string[];
    try {
      versions = readdirSync(this.root);
    } catch {
      return; // nothing kept yet
    }
    for (const v of versions) {
      const dir = join(this.root, v);
      let names: string[];
      try {
        names = readdirSync(dir);
      } catch {
        continue;
      }
      for (const name of names) {
        const m = FILE.exec(name);
        if (!m || m[1] >= cutoff) continue;
        rmSync(join(dir, name), { force: true });
        this.boards.delete(join(dir, name));
      }
    }
  }

  /** Where `s` would land for `uid` on board `b`: false when it would not make the board or beat their own. */
  private static places(b: Entry[], uid: string, s: number): boolean {
    const own = b.find((e) => e.uid === uid);
    if (own && own.s >= s) return false;
    return b.length < KEEP || s > b[b.length - 1].s || own !== undefined;
  }

  /** POST /g. */
  async post(req: IncomingMessage, res: ServerResponse, head: Record<string, string>): Promise<void> {
    const addr = addressOf(req);
    const declared = Number(req.headers['content-length']);
    if (!this.budget.take(addr, Number.isFinite(declared) ? declared : 0)) {
      return say(res, 429, 'slow down', { ...head, 'retry-after': '60' });
    }
    const body = await readBody(req, GHOST_BODY, (n) => this.budget.add(addr, n));
    if (body === null) return say(res, 413, 'too big', head);
    let sent: { uid?: unknown; g?: unknown };
    try {
      sent = JSON.parse(body);
    } catch {
      return say(res, 400, 'junk', head);
    }
    const uid = sent?.uid;
    if (typeof uid !== 'string' || !UID.test(uid) || !sent.g || typeof sent.g !== 'object') {
      return say(res, 400, 'junk', head);
    }
    const now = this.now();
    const today = Math.floor(now / MS_DAY);
    this.prune(today);
    // Cheap first: a run that would not make the board, or that the player already beat, is not replayed.
    const claim = (sent.g as { s?: unknown }).s;
    if (typeof claim !== 'number') return say(res, 400, 'junk', head);
    const near = [today, today - 1, today + 1, today - 2].map((d) => this.board(this.fileFor(SIM, d)));
    if (!near.some((b) => GhostBoard.places(b, uid, claim))) return say(res, 200, 'not top', head);
    if (!this.replays.take(addr, 0, now) || !this.takeMinute(now)) {
      return say(res, 429, 'slow down', { ...head, 'retry-after': '60' });
    }
    let v: Verdict;
    try {
      v = await this.replay(sent.g, today);
    } catch (e) {
      console.error(`ghost replay threw: ${String(e)}`);
      return say(res, 422, 'unplayable', head);
    }
    if (!v.ok) return say(res, v.why === 'junk' ? 400 : 422, v.why, head);
    const file = this.fileFor(SIM, v.day);
    const b = this.board(file);
    if (!GhostBoard.places(b, uid, v.score)) return say(res, 200, 'not top', head);
    const next = b.filter((e) => e.uid !== uid);
    next.push({ uid, s: v.score, g: v.ghost, t: now });
    next.sort((a, c) => c.s - a.s || a.t - c.t);
    try {
      this.save(file, next.slice(0, KEEP));
    } catch (e) {
      console.error(`ghost store failed: ${String(e)}`);
      return say(res, 500, 'sorry', head);
    }
    say(res, 201, 'kept', head);
  }

  /** One replay at a time, and after each the process is free for as long as it took: it is 60-100 ms on the only
   *  thread there is, and a burst of them back to back held every race and every batch up for seconds (§3.3.269). */
  private replay(g: unknown, today: number): Promise<Verdict> {
    let took = 0;
    const turn = this.line.then(() => {
      const from = performance.now();
      try {
        return this.verify(g, today);
      } finally {
        took = performance.now() - from;
      }
    });
    const rest = (): Promise<unknown> => new Promise((go) => setTimeout(go, took));
    this.line = turn.then(rest, rest);
    return turn;
  }

  private takeMinute(now: number): boolean {
    if (this.minute.until <= now) this.minute = { until: now + 60_000, n: 0 };
    return ++this.minute.n <= this.perMin;
  }

  /** GET /g?v=&day=&near=. */
  get(url: URL, res: ServerResponse, head: Record<string, string>): void {
    const v = Number(url.searchParams.get('v'));
    const day = Number(url.searchParams.get('day'));
    const near = Number(url.searchParams.get('near') ?? 0);
    if (!Number.isInteger(day) || !Number.isFinite(near)) return say(res, 400, 'v=&day=&near=', head);
    const today = Math.floor(this.now() / MS_DAY);
    // another build's ghost cannot be played, and a day far from ours is none the game would ask for
    if (v !== SIM || Math.abs(day - today) > 2) return none(res, head);
    const b = this.board(this.fileFor(SIM, day));
    if (!b.length) return none(res, head);
    let pick = b[0];
    for (const e of b) if (e.s > near) pick = e;
    res.writeHead(200, {
      ...head,
      'content-type': 'application/json',
      'cache-control': 'public, max-age=60',
    });
    res.end(JSON.stringify({ s: pick.s, g: pick.g }));
  }
}

function none(res: ServerResponse, head: Record<string, string>): void {
  res.writeHead(204, { ...head, 'cache-control': 'public, max-age=60' });
  res.end();
}

function say(res: ServerResponse, status: number, body: string, head: Record<string, string>): void {
  res.writeHead(status, { 'content-type': 'text/plain;charset=utf-8', ...head });
  res.end(`${body}\n`);
}
