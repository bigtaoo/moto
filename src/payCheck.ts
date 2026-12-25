// P07 (§3.3.235): asking our own server whether a purchase stands (server/iap.ts, which asks Playgama), before
// its goods are given. In the store's lazy chunk with src/platformPay.ts.
//
// Only a clear "no" holds the goods back. A server that is down, slow or not set up is our trouble and not the
// player's, who has paid: the goods are given, the purchase is kept in the save as owed a check (`mon.toCheck`)
// and asked about again at every launch. A "no" that comes that late takes nothing back -- the cash may be spent
// already, and one wrong "no" would be taking what somebody paid for -- it is only counted.

import { payHost } from './platform';
import { telemetryUrl } from './collect';
import type { Save } from './meta';

/**
 * How a check came out. The server's: `ok`; `bad` Playgama says it does not stand; `used` another player had it;
 * `late` nobody answered; `off` not set up there. Ours, not asked at all: `other` a platform Playgama does not
 * check; `noproof` a purchase without the token it is checked by; `none` no server (a dev build).
 */
export type Check = 'ok' | 'bad' | 'used' | 'late' | 'off' | 'other' | 'noproof' | 'none';
const ANSWERS: readonly unknown[] = ['ok', 'bad', 'used', 'late', 'off', 'other'];

/** The whole trip. The server gives Playgama five seconds of it. */
export const CHECK_MS = 8000;
/** Purchases kept owing a check: how many, for how long, and the longest one worth keeping in a save. */
export const OWED = 5;
const OWED_S = 30 * 86_400;
const OWED_LEN = 4000;

/** Where each platform the check knows puts its proof. `null`: the whole purchase is sent as it is. */
const PROOF: Record<string, string | null> = {
  playgama: 'jwt',
  msn: 'receiptSignature',
  microsoft_store: null,
};

export const refused = (c: Check): boolean => c === 'bad' || c === 'used';
const unanswered = (c: Check): boolean => c === 'late' || c === 'off';

/** Ask about `got`, what the Bridge gave for product `id`. Never rejects. */
export async function check(save: Save, id: string, got: unknown): Promise<Check> {
  const to = telemetryUrl();
  if (!to || typeof fetch !== 'function') return 'none';
  const p = payHost().bridge?.platform.id ?? '';
  const proof = PROOF[p];
  if (proof === undefined) return 'other';
  if (!got || typeof got !== 'object') return 'noproof';
  if (proof && !(got as Record<string, unknown>)[proof]) return 'noproof';
  const stop = typeof AbortController === 'function' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Check>((done) => {
    timer = setTimeout(() => {
      done('late');
      stop?.abort();
    }, CHECK_MS);
  });
  const ask = async (): Promise<Check> => {
    try {
      const res = await fetch(to.replace(/\/c$/, '/iap'), {
        method: 'POST',
        body: JSON.stringify({ p, id, who: save.uid, d: got }),
        headers: { 'content-type': 'text/plain' }, // no preflight, as the collector's own posts
        credentials: 'omit',
        signal: stop?.signal,
      });
      const v = res.ok ? ((await res.json()) as { v?: unknown } | null)?.v : null;
      return ANSWERS.includes(v) ? (v as Check) : 'late';
    } catch {
      return 'late';
    }
  };
  return Promise.race([ask(), late]).finally(() => clearTimeout(timer));
}

interface Owed {
  p: string;
  d: unknown;
  /** When it was bought, unix seconds. */
  t: number;
}
const owed = (save: Save): Owed[] =>
  Array.isArray(save.mon.toCheck)
    ? (save.mon.toCheck as unknown[]).filter((x): x is Owed => typeof (x as Owed | null)?.p === 'string')
    : [];

function keep(save: Save, list: Owed[]): void {
  if (list.length) save.mon.toCheck = list.slice(-OWED);
  else delete save.mon.toCheck;
}

/** Given on `c`: when nobody answered, note the purchase to be asked about later. The caller writes the save. */
export function owe(save: Save, id: string, got: unknown, c: Check): void {
  if (!unanswered(c) || JSON.stringify(got).length > OWED_LEN) return;
  keep(save, [...owed(save), { p: id, d: got, t: Math.round(Date.now() / 1000) }]);
}

/**
 * Ask again about what was given unchecked, oldest first, and stop at the first nobody answers. `told` hears each
 * answer. Resolves whether the save changed.
 */
export async function recheck(save: Save, told: (id: string, c: Check) => void): Promise<boolean> {
  const all = owed(save);
  const old = Date.now() / 1000 - OWED_S;
  const left = all.filter((x) => x.t > old);
  while (left.length) {
    const c = await check(save, left[0].p, left[0].d);
    if (unanswered(c) || c === 'none') break;
    told(left[0].p, c);
    left.shift();
  }
  if (left.length === all.length) return false;
  keep(save, left);
  return true;
}
