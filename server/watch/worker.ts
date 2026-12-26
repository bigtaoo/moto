// P14: the watcher. It runs on Cloudflare and not on the box, because a box that is down cannot say so.
// Once a minute it asks the collector how it is and mails the owner when something breaks and when it is over;
// once a day it copies the days that are missing to a private bucket (R2) and mails a digest of the errors.
// Deployed by hand with scripts/watch.mjs, configured in wrangler/watch.jsonc, described in server/README.md.
//
// Only the class and the handler are exported: Cloudflare refuses an entry file that exports a plain value.
//
// One Durable Object holds the state and does the work. It is the only instance there is and its storage is
// read back at once as it was written, so two minutes that overlap cannot both send the same mail.
import type { Digest, Status } from '../ops.ts';
import { alertLetter, digestLetter, type BackupState, type Letter } from './mail.ts';
import { KEEP_DAYS, PAUSE, step, TIMEOUT, TRIES, type Look, type Watching } from './rules.ts';

// The few pieces of Cloudflare's API used here, written out: the repository has no other use for its types.
interface Bucket {
  list(o: {
    prefix: string;
    cursor?: string;
  }): Promise<{ objects: { key: string }[]; truncated: boolean; cursor?: string }>;
  put(key: string, body: ReadableStream, o: { sha256: string }): Promise<unknown>;
  delete(keys: string[]): Promise<void>;
}
interface Storage {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
}
export interface Env {
  /** The collector, e.g. https://dx.gamestao.com */
  SERVER: string;
  MAIL_FROM: string;
  /** IANA zone the mails tell the time in; scripts/watch.mjs passes the owner's. */
  ZONE?: string;
  /** Secrets: who gets the mails, and the collector's EXPORT_TOKEN. */
  ALERT_TO?: string;
  EXPORT_TOKEN?: string;
  EMAIL: { send(m: { from: string; to: string; subject: string; text: string }): Promise<unknown> };
  /** Absent when the backup was left out at setup. */
  BACKUPS?: Bucket;
}
export interface Namespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(url: string): Promise<Response> };
}
/** The clock, so a test can live through an outage in a millisecond. */
export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

/** Minutes of the UTC day: yesterday is over and backed up, then the digest, which says how the backup went. */
const BACKUP_AT = 3 * 60 + 40;
const DIGEST_AT = 6 * 60 + 10;
/** No figures by then: the digest goes out and says so, because a morning without one means the watcher is dead. */
const DIGEST_LATEST = 10 * 60;
const RETRY = 30 * 60_000;

const DAY_MS = 86_400_000;
const PREFIX = 'day/';
const KEY = /^day\/(\d{4}-\d{2}-\d{2})\.tar\.gz$/;
const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const why = (e: unknown): string => (e instanceof Error ? e.message : String(e)).slice(0, 200);

interface Chores {
  /** The day whose digest went out, and whose backup is complete. */
  digest?: string;
  backedUp?: string;
  backup: BackupState;
  /** Not again before, after a failure. */
  digestNext?: number;
  backupNext?: number;
}

export class Watch {
  private readonly store: Storage;
  private readonly env: Env;
  private readonly clock: Clock;
  private readonly http: typeof fetch;
  private checking?: Promise<void>;
  private choring?: Promise<void>;
  private status?: Status;

  constructor(
    ctx: { storage: Storage },
    env: Env,
    clock: Clock = { now: Date.now, sleep: (ms) => new Promise((done) => setTimeout(done, ms)) },
    get: typeof fetch = (...a) => fetch(...a),
  ) {
    this.store = ctx.storage;
    this.env = env;
    this.clock = clock;
    this.http = get;
  }

  /** The cron's call; the Worker has no address, so nothing else gets here. */
  async fetch(): Promise<Response> {
    if (!this.env.ALERT_TO?.trim()) throw new Error('ALERT_TO is not set: nobody would hear of anything');
    // A slow look or a long upload runs into the next minute: that minute waits for it and starts no second one.
    this.checking ??= this.check().finally(() => {
      this.checking = undefined;
    });
    await this.checking;
    this.choring ??= this.chores().finally(() => {
      this.choring = undefined;
    });
    await this.choring;
    return new Response('ok');
  }

  private send({ subject, text }: Letter): Promise<unknown> {
    return this.env.EMAIL.send({ from: this.env.MAIL_FROM, to: (this.env.ALERT_TO ?? '').trim(), subject, text });
  }

  private ask(path: string, timeout = TIMEOUT): Promise<Response> {
    return this.http(`${this.env.SERVER}${path}`, {
      headers: { authorization: `Bearer ${(this.env.EXPORT_TOKEN ?? '').trim()}` },
      // the token must not follow a redirect somewhere else
      redirect: 'manual',
      signal: AbortSignal.timeout(timeout),
    });
  }

  private async look(): Promise<Look> {
    try {
      const r = await this.ask('/ops/status');
      if (r.ok) return { up: true, status: (await r.json()) as Status };
      await r.body?.cancel();
    } catch {
      // /health decides whether it is down or only this answer is slow
    }
    try {
      const r = await this.ask('/health');
      const said = (await r.text()).trim();
      if (r.ok) return { up: true };
      // these two words are the collector's own (index.ts); any other 503 is somebody's in front of it
      if (r.status === 503 && said === 'no room') return { up: true, room: '磁盘只剩不到 256 MB' };
      if (r.status === 503 && said === 'unreadable') return { up: true, room: '数据文件夹读不了' };
      if (r.status === 530) return { up: false, why: '隧道没有连上（530）：整台机器、网络或 dx-tunnel 停了' };
      if (r.status === 502) return { up: false, why: '隧道在，但收集器没有应答（502）：dx-collector 停了' };
      return { up: false, why: `/health 答的是 ${r.status}` };
    } catch (e) {
      return { up: false, why: `/health 没有应答：${why(e)}` };
    }
  }

  private async check(): Promise<void> {
    let look = await this.look();
    for (let i = 1; i < TRIES && !look.up; i++) {
      await this.clock.sleep(PAUSE);
      look = await this.look();
    }
    this.status = look.up ? look.status : undefined;
    const was = (await this.store.get<Watching>('watching')) ?? { faults: {}, log: [] };
    const zone = this.env.ZONE || 'UTC';
    const { next, failed } = await step(was, look, this.clock.now(), async (news) => {
      await this.send(alertLetter(news, zone));
    });
    await this.store.put('watching', next);
    for (const e of failed) console.error(`mail not sent, trying again next minute: ${why(e)}`);
  }

  private async chores(): Promise<void> {
    const c = (await this.store.get<Chores>('chores')) ?? { backup: { kept: 0, missing: 0 } };
    const now = this.clock.now();
    const minute = Math.floor((now % DAY_MS) / 60_000);
    const yesterday = dayOf(now - DAY_MS);
    const { BACKUPS } = this.env;
    if (BACKUPS && minute >= BACKUP_AT && c.backedUp !== yesterday && now >= (c.backupNext ?? 0)) {
      try {
        if (await this.backup(BACKUPS, c.backup, now)) c.backedUp = yesterday;
        c.backup.error = undefined;
      } catch (e) {
        c.backup.error = why(e);
        c.backupNext = now + RETRY;
        console.error(`backup: ${why(e)}`);
      }
      await this.store.put('chores', c);
    }
    if (minute >= DIGEST_AT && c.digest !== yesterday && now >= (c.digestNext ?? 0)) {
      const digest = await this.digest(yesterday, minute >= DIGEST_LATEST);
      if (!digest) return;
      try {
        await this.send(
          digestLetter({
            day: yesterday,
            digest,
            backup: BACKUPS ? c.backup : null,
            watching: (await this.store.get<Watching>('watching')) ?? { faults: {}, log: [] },
            status: this.status,
            zone: this.env.ZONE || 'UTC',
          }),
        );
        c.digest = yesterday;
      } catch (e) {
        c.digestNext = now + RETRY;
        console.error(`digest not sent: ${why(e)}`);
      }
      await this.store.put('chores', c);
    }
  }

  /** The day's figures, or why there are none, or null to ask again in a minute. */
  private async digest(day: string, late: boolean): Promise<Digest | string | null> {
    let reason: string;
    try {
      const r = await this.ask(`/ops/digest?day=${day}`, 60_000);
      if (r.ok) return (await r.json()) as Digest;
      await r.body?.cancel();
      if (r.status === 404) return '服务器不认这把令牌，或者还没装 P14 的更新';
      if (r.status === 503) return '服务器还没装 P14 的更新，现在只看得出它在不在、盘满没满';
      reason = `服务器答的是 ${r.status}`;
    } catch (e) {
      reason = why(e);
    }
    return late ? reason : null;
  }

  /** Copies one missing day, the newest first, and says whether that was the last. One a minute: a gap or the whole
   *  history fills by itself, and no single run is long. */
  private async backup(bucket: Bucket, state: BackupState, now: number): Promise<boolean> {
    const today = dayOf(now);
    const oldest = dayOf(now - KEEP_DAYS * DAY_MS);
    const r = await this.ask('/days');
    if (!r.ok) throw new Error(`/days 答的是 ${r.status}`);
    const days = (await r.text()).split('\n').filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today && d >= oldest);
    const have = new Set<string>();
    let cursor: string | undefined;
    do {
      const page = await bucket.list({ prefix: PREFIX, cursor });
      for (const { key } of page.objects) {
        const day = KEY.exec(key)?.[1];
        if (day) have.add(day);
      }
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    // by the day in the name and not the upload's date: the first run uploads days a month old
    const old = [...have].filter((d) => d < oldest);
    if (old.length) await bucket.delete(old.slice(0, 1000).map((d) => `${PREFIX}${d}.tar.gz`));
    for (const d of old) have.delete(d);
    const missing = days.filter((d) => !have.has(d)).sort();
    const note = () => Object.assign(state, { last: [...have].sort().pop(), kept: have.size, missing: missing.length });
    note();
    const day = missing.pop();
    if (!day) return true;
    await this.copy(bucket, day);
    have.add(day);
    note();
    return !missing.length;
  }

  private async copy(bucket: Bucket, day: string): Promise<void> {
    const r = await this.ask(`/ops/backup?day=${day}`, 10 * 60_000);
    const size = Number(r.headers.get('x-size'));
    const sha256 = r.headers.get('x-sha256');
    if (!r.ok || !r.body || !size || !sha256) {
      await r.body?.cancel();
      throw new Error(r.status === 503 ? '服务器还没装 P14 的更新' : `/ops/backup 答的是 ${r.status}`);
    }
    // R2 takes a stream only when it knows the length, and refuses the object when the hash is not this one:
    // a copy cut short on the way never becomes a backup
    const Fixed = (globalThis as { FixedLengthStream?: new (n: number) => TransformStream }).FixedLengthStream;
    const { readable, writable } = Fixed ? new Fixed(size) : new TransformStream();
    await Promise.all([bucket.put(`${PREFIX}${day}.tar.gz`, readable, { sha256 }), r.body.pipeTo(writable)]);
  }
}

export default {
  async scheduled(_event: unknown, env: Env & { WATCH: Namespace }): Promise<void> {
    await env.WATCH.get(env.WATCH.idFromName('one')).fetch('https://watch/tick');
  },
};
