// P07 (§3.3.235): what the player bought, checked with Playgama before the game gives it (src/payCheck.ts).
//
//   POST /iap   {p, id, who, d}: the platform's id, the product, the save's anonymous id, and the purchase
//               just as the Bridge gave it. Answered 200 with {v: one of the VERDICTS}; anything else (400,
//               413, 429, 500, 503) means "not asked", which the game treats like `late`.
//
// The purchase goes on to the Bridge's own verify endpoint, `{platform, type: 'purchase', data}`, which knows
// three platforms and, by its docs, wants no key. Its address is IAP_VERIFY_URL and that is also the switch:
// without it every purchase is answered `off`, never `ok` -- nothing here passes what nobody checked.
//
// Only a clear `success: false` is `bad`. A timeout, a 5xx, an answer that is not JSON are Playgama not
// answering, and the player has paid by then.
//
// Replay: an accepted purchase is claimed by the id that brought it, and the same one asking again is `ok`
// (a lost answer is asked for again), while another id is `used` -- for a pack, which is spent; the two
// permanent products are given back on every device the player signs in on, so another id is no fraud there.
//
// Storage: COLLECT_DIR/iap/claims.ndjson, a line per claim: hashes of the order and of the id, the product and
// the time. The purchase itself, the order number, the id and the address are neither kept nor logged.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { addressOf, Budget, LineFile, readBody } from './limits.ts';

/** ok: Playgama stands by it. bad: it does not. used: another player's. off: no IAP_VERIFY_URL. late: Playgama
 *  gave no answer. other: not a platform the endpoint knows. */
export type Verdict = 'ok' | 'bad' | 'used' | 'off' | 'late' | 'other';

/** The longest body: a purchase with its signed token is one or two kilobytes. */
export const IAP_BODY = 16_000;
/** The platforms the verify endpoint knows (the Bridge's docs), and what the game sells there: whether each is
 *  spent when it is used. src/platformPay.ts PRODUCTS is the other end; iap.test.ts keeps them the same. */
export const PLATFORMS: readonly string[] = ['playgama', 'msn', 'microsoft_store'];
export const SPENT: Readonly<Record<string, boolean>> = {
  no_ads: false,
  starter_pack: false,
  cash_pack_small: true,
  // P08: the two bigger ones, spent the same way
  cash_pack_medium: true,
  cash_pack_large: true,
};
/** Purchases an address, and the whole server, may have checked in a minute. */
const PER_ADDR = 10;
const PER_MIN = 60;
/** How long Playgama may take. The game waits 8 s for the whole trip. */
const ASK_MS = 5_000;
/** Playgama's answer is a few hundred bytes. One without end would fill this process within its five seconds. */
const SAID = 64 * 1024;
const UID = /^[a-z0-9]{1,40}$/;
/** Answers that say something about us or about Playgama's day, not about the purchase. */
const NOT_ABOUT_IT = new Set([401, 403, 404, 408, 429]);

const hash = (kind: string, v: string): string =>
  createHash('sha256').update(`${kind}:${v}`).digest('base64url').slice(0, 32);

export interface IapOptions {
  dir: string;
  /** The collector's own budget (index.ts): a check counts against it like a batch does. */
  budget: Budget;
  /** The verify endpoint; IAP_VERIFY_URL unless a test says otherwise. '' answers `off`. */
  verifyUrl?: string;
  askMs?: number;
  perAddr?: number;
  perMin?: number;
}

export class IapDesk {
  private readonly file: string;
  private readonly lines = new LineFile();
  private readonly budget: Budget;
  private readonly url: string;
  private readonly askMs: number;
  private readonly checks: Budget;
  private readonly perMin: number;
  private minute = { until: 0, n: 0 };
  /** Who claimed each order, by the order's hash. */
  private readonly claims = new Map<string, string>();

  constructor({
    dir,
    budget,
    verifyUrl = process.env.IAP_VERIFY_URL ?? '',
    askMs = ASK_MS,
    perAddr = PER_ADDR,
    perMin = PER_MIN,
  }: IapOptions) {
    this.file = join(dir, 'iap', 'claims.ndjson');
    this.budget = budget;
    this.url = verifyUrl;
    this.askMs = askMs;
    this.checks = new Budget(perAddr);
    this.perMin = perMin;
    if (!verifyUrl) console.warn('IAP_VERIFY_URL is not set: purchases are not checked (/iap answers "off")');
    this.load();
  }

  private load(): void {
    let lines: string[];
    try {
      lines = readFileSync(this.file, 'utf8').split('\n');
    } catch {
      return; // nothing claimed yet
    }
    for (const line of lines) {
      try {
        const { o, w } = JSON.parse(line) as { o: string[]; w: string };
        for (const k of o) if (!this.claims.has(k)) this.claims.set(k, w);
      } catch {
        // a blank line, or the half a line a crash left
      }
    }
  }

  /** POST /iap. Never rejects. */
  async post(req: IncomingMessage, res: ServerResponse, head: Record<string, string>): Promise<void> {
    try {
      await this.answer(req, res, head);
    } catch (e) {
      console.error(`iap: ${e instanceof Error ? e.name : 'error'}`); // the name only: a message may quote the purchase
      if (!res.headersSent) say(res, 500, 'sorry', head);
    }
  }

  private async answer(req: IncomingMessage, res: ServerResponse, head: Record<string, string>): Promise<void> {
    const addr = addressOf(req);
    const declared = Number(req.headers['content-length']);
    if (!this.budget.take(addr, Number.isFinite(declared) ? declared : 0)) return slow(res, head);
    const body = await readBody(req, IAP_BODY, (n) => this.budget.add(addr, n));
    if (body === null) return say(res, 413, 'too big', head);
    let sent: { p?: unknown; id?: unknown; who?: unknown; d?: unknown } | null;
    try {
      sent = JSON.parse(body);
    } catch {
      return say(res, 400, 'junk', head);
    }
    const { p, id, who, d } = sent ?? {};
    const known = typeof id === 'string' && Object.keys(SPENT).includes(id);
    if (typeof p !== 'string' || !known || typeof who !== 'string' || !UID.test(who)) {
      return say(res, 400, 'junk', head);
    }
    if (!d || typeof d !== 'object' || Array.isArray(d)) return say(res, 400, 'junk', head);
    if (!PLATFORMS.includes(p)) return give(res, 'other', head);
    if (!this.url) return give(res, 'off', head);
    const now = Date.now();
    if (!this.checks.take(addr, 0, now) || !this.takeMinute(now)) return slow(res, head);
    give(res, await this.check(p, id as string, who, d as Record<string, unknown>), head);
  }

  private takeMinute(now: number): boolean {
    if (this.minute.until <= now) {
      this.minute = { until: now + 60_000, n: 0 };
      this.checks.sweep(now);
    }
    return ++this.minute.n <= this.perMin;
  }

  private async check(p: string, id: string, who: string, d: Record<string, unknown>): Promise<Verdict> {
    const said = await this.ask(p, d);
    if (said === null) {
      console.warn(`iap: no answer about a ${id} on ${p}`);
      return 'late';
    }
    if (said.success !== true) {
      console.warn(`iap: ${id} on ${p} refused: ${masked(said.errorMessage)}`);
      return 'bad';
    }
    // Playgama's word for the product, where it is one of ours: a cheap one's receipt does not buy a dear one.
    // Another name may be the platform's own for the same thing, so it passes, and the log says so.
    const named = said.productId;
    if (typeof named === 'string' && named && named !== id) {
      console.warn(`iap: asked about ${id}, told ${masked(named)}`);
      if (Object.keys(SPENT).includes(named)) return 'bad';
    }
    return this.claim(id, who, orderKeys(said, d));
  }

  /** What the endpoint says, or null when it says nothing that can be read. */
  private async ask(platform: string, data: Record<string, unknown>): Promise<Record<string, unknown> | null> {
    try {
      const r = await fetch(this.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ platform, type: 'purchase', data }),
        redirect: 'error',
        signal: AbortSignal.timeout(this.askMs),
      });
      const v: unknown = JSON.parse(await short(r));
      if (r.status >= 500 || NOT_ABOUT_IT.has(r.status) || !v || typeof v !== 'object') return null;
      const said = v as Record<string, unknown>;
      return said.success === false || (said.success === true && r.ok) ? said : null;
    } catch {
      return null;
    }
  }

  /** Written down before it counts, in one go after the last await: two at once cannot both be first. */
  private claim(id: string, who: string, keys: string[]): Verdict {
    const w = hash('who', who);
    const held = keys.map((k) => this.claims.get(k)).filter((x) => x !== undefined);
    if (SPENT[id] && held.some((x) => x !== w)) {
      console.warn(`iap: a ${id} already claimed by another player`);
      return 'used';
    }
    const fresh = keys.filter((k) => !this.claims.has(k));
    if (fresh.length) {
      mkdirSync(join(this.file, '..'), { recursive: true });
      this.lines.append(this.file, JSON.stringify({ o: fresh, w, id, t: Date.now() }));
      for (const k of fresh) this.claims.set(k, w);
    }
    return 'ok';
  }
}

/** An answer's text, or a throw once it is over `SAID`; leaving the loop hangs up on whoever is still sending. */
async function short(r: Response): Promise<string> {
  const got: Uint8Array[] = [];
  let n = 0;
  for await (const part of r.body ?? []) {
    n += part.length;
    if (n > SAID) throw new Error('too long');
    got.push(part);
  }
  return Buffer.concat(got).toString('utf8');
}

/** What this purchase is known by: the order as Playgama names it, never as the player's own copy does -- that
 *  could be changed with the token left as it was -- and the token itself. */
function orderKeys(said: Record<string, unknown>, d: Record<string, unknown>): string[] {
  const keys: string[] = [];
  for (const [kind, v] of [
    ['order', said.orderId],
    ['external', said.externalId],
    ['proof', d.jwt ?? d.receiptSignature],
  ] as const) {
    if ((typeof v === 'string' && v) || typeof v === 'number') keys.push(hash(kind, String(v)));
  }
  return keys.length ? keys : [hash('data', JSON.stringify(d))];
}

/** Playgama's words for the log, short, with anything long enough to be an order or a token struck out. */
const masked = (v: unknown): string =>
  typeof v === 'string' ? v.replace(/[^\s"',:;]{16,}/g, '***').slice(0, 120) : 'no reason given';

const give = (res: ServerResponse, v: Verdict, head: Record<string, string>): void => {
  res.writeHead(200, { ...head, 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify({ v }));
};

const slow = (res: ServerResponse, head: Record<string, string>): void =>
  say(res, 429, 'slow down', { ...head, 'retry-after': '60' });

function say(res: ServerResponse, status: number, body: string, head: Record<string, string>): void {
  res.writeHead(status, { 'content-type': 'text/plain;charset=utf-8', ...head });
  res.end(`${body}\n`);
}
