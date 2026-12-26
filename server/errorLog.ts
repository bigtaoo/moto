// P14: what the day files say about errors, for the outside watcher (server/watch/). One DayScan reads one
// day's file as it grows and keeps counts, never lines: who was there, whose game broke, and each error's
// words with how many people it reached. ops.ts asks the questions; this file only counts.
//
// Nothing in here hands out an id. The words of an error come from players' browsers and end up in a mail,
// so `clean` takes out addresses, mail addresses, ids and anything that is not printable text.
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { setImmediate as breathe } from 'node:timers/promises';
import type { Stored } from './wire.ts';

/** Reports of something slow or missing on the player's side, not of something of ours that broke. They go in
 *  the daily digest and never raise an alarm: about one session in ten has one on an ordinary day (12-11..24). */
const SOFT = new Set(['stall', 'boot_slow', 'no_webgl', 'save_read_late', 'board_cap']);
/** What could not be written (`what`, X01): the save, its spare copy, a broken save set aside. */
export type SavePart = 'save' | 'bak' | 'broken';

const CHUNK = 1024 * 1024;
/** Bytes of a day read at most. A real day is a few MB; past this it is a flood, and `cut` says so. */
const MAX_SCAN = 64 * 1024 * 1024;
/** Different errors kept a day. Anyone can post to /c, so the list has to have an end. */
const MAX_WORDS = 400;
/** Reports a day that wait for their stack (src/errStack.ts sends it a moment later, as an event of its own). */
const MAX_WAITING = 5000;

export interface Words {
  text: string;
  at?: string;
  /** The cleaned stack, `f a.js:1:2 < g b.js:3:4` (wire.ts STACK). */
  stack?: string;
  soft: boolean;
  people: Set<string>;
  reports: number;
}

/** Text from a player's browser, fit for a mail: one printable line with no address, mail address or id of theirs. */
function plain(s: unknown, ids: string[]): string {
  let out = typeof s === 'string' ? s : '';
  for (const id of ids) if (id.length >= 6) out = out.split(id).join('…');
  return out
    .replace(/[\p{C}\p{Z}]+/gu, ' ')
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S*/gi, '[url]')
    .replace(/\bwww\.\S*/gi, '[url]')
    .replace(/\S+@\S+\.\S+/g, '[mail]')
    .trim();
}

/** An error's words, with the numbers and hashes that differ from one report to the next taken out. */
export function clean(s: unknown, max = 80, ids: string[] = []): string {
  const out = plain(s, ids)
    // a run of 8 or more letters and digits with a digit in it is a hash or an id, not a word
    .replace(/\b(?=[a-z_-]*\d)[a-z\d_-]{8,}\b/gi, '#')
    .replace(/\d+/g, '#');
  return [...out].slice(0, max).join('');
}

/** One day's file, read once and then only where it grew. */
export class DayScan {
  readonly day: string;
  /** person -> when they were last heard from, and when something of ours last broke for them */
  readonly seen = new Map<string, number>();
  readonly hurt = new Map<string, number>();
  readonly words = new Map<string, Words>();
  readonly writes: Record<SavePart, { people: Set<string>; reports: number }> = {
    save: { people: new Set(), reports: 0 },
    bak: { people: new Set(), reports: 0 },
    broken: { people: new Set(), reports: 0 },
  };
  batches = 0;
  cut = false;
  private readonly file: string;
  private readonly max: number;
  /** session, kind and n of a report that had something thrown -> its words */
  private readonly waiting = new Map<string, Words>();
  private at = 0;
  private rest: Buffer = Buffer.alloc(0);

  constructor(day: string, file: string, max = MAX_SCAN) {
    this.day = day;
    this.file = file;
    this.max = max;
  }

  /** Read what was added since the last call, a chunk at a time, letting the server answer in between. */
  async read(): Promise<this> {
    let fd: number;
    try {
      fd = openSync(this.file, 'r');
    } catch {
      return this; // no file: nobody came that day
    }
    try {
      const chunk = Buffer.alloc(CHUNK);
      while (this.at < fstatSync(fd).size) {
        if (this.at >= this.max) {
          this.cut = true;
          break;
        }
        const n = readSync(fd, chunk, 0, CHUNK, this.at);
        if (!n) break;
        this.at += n;
        const data = Buffer.concat([this.rest, chunk.subarray(0, n)]);
        // up to the last whole line; the rest waits for its end (a batch being written, or the next chunk)
        const end = data.lastIndexOf(10) + 1;
        this.rest = Buffer.from(data.subarray(end));
        for (const line of data.toString('utf8', 0, end).split('\n')) if (line) this.line(line);
        await breathe();
      }
    } finally {
      closeSync(fd);
    }
    return this;
  }

  private line(line: string): void {
    let b: Stored | null;
    try {
      b = JSON.parse(line) as Stored | null;
    } catch {
      return; // a line cut short by a crash is one batch lost, not a day
    }
    if (typeof b?.sid !== 'string' || !Array.isArray(b.evs)) return;
    this.batches++;
    const who = b.uid ?? b.sid;
    this.seen.set(who, b.rt);
    for (const e of b.evs) {
      const d: Record<string, unknown> = e.d ?? {};
      const key = `${b.sid} ${d.kind} ${d.n}`;
      if (e.e === 'error_stack') {
        const w = this.waiting.get(key);
        const stack = plain(d.stack, [b.sid, b.uid ?? '']);
        if (w && stack) w.stack = stack;
        this.waiting.delete(key);
      }
      if (e.e !== 'error_report') continue;
      const kind = clean(d.kind, 24) || '?';
      const ids = [b.sid, b.uid ?? ''];
      const what = clean(d.what, 24, ids);
      const msg = clean(d.msg, 80, ids);
      if (kind === 'save_write') {
        // builds from before X01 say only that the write failed, and that was always the save itself
        const part = what === 'bak' || what === 'broken' ? this.writes[what] : this.writes.save;
        part.people.add(who);
        part.reports++;
      }
      const soft = SOFT.has(kind);
      if (!soft) this.hurt.set(who, b.rt);
      const text = kind + (what ? ` (${what})` : '') + (msg ? `: ${msg}` : '');
      let w = this.words.get(text);
      if (!w) {
        if (this.words.size >= MAX_WORDS) continue;
        w = { text, soft, people: new Set(), reports: 0 };
        this.words.set(text, w);
      }
      w.people.add(who);
      w.reports++;
      const at = plain(d.at, ids).slice(0, 90); // file:line:column, where the numbers are the point
      if (at) w.at = at;
      if (at && this.waiting.size < MAX_WAITING) this.waiting.set(key, w);
    }
  }
}
