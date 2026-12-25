// P13: fetch the remote switches (src/remote.ts) from our own server, `GET /config` (server/README.md). Its own
// chunk, asked for once by src/app/afterReady.ts; nothing waits for it. Not there, slow (TIMEOUT_MS,
// the body included), an error, or a file that is not in order: the game is the built-in one, and no word of it.
// With no collector configured (a dev build, a test) nothing is fetched.
//
//   { "ads":      { "double_cash": false },
//     "products": { "cash_pack_small": false },
//     "depts":    { "hunt": false },
//     "events":   { "2026-12-28": false, "2027-01-04": { "first": "2027-01-05", "last": "2027-01-08" } } }
//
// Every key may be left out. A key we don't know is passed over; a value that isn't what it should be drops the
// whole file, since a file with one slip in it may have others.

import { telemetryUrl } from './collect';
import { dayOf } from './metrics';
import { setRemote, type EventDays, type Remote } from './remote';

export const TIMEOUT_MS = 2_000;

/** The switches' address: the collector's, `/c` becoming `/config`. '' when there is no collector. */
export function configUrl(): string {
  const c = telemetryUrl();
  return /\/c$/.test(c) ? c.replace(/\/c$/, '/config') : '';
}

type Obj = Record<string, unknown>;

/** What isn't in order; `fetchRemote` drops the file for it. */
class Bad extends Error {}

function obj(v: unknown, at: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Bad(`${at}: not an object`);
  return v as Obj;
}

/** "2027-01-04" as a `dayOf` day. */
function dayAt(v: unknown, at: string): number {
  const ms = typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? Date.parse(`${v}T00:00:00Z`) : Number.NaN;
  // back to text: "2027-02-30" must not become the 2nd of March
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== v) throw new Bad(`${at}: not a date`);
  return dayOf(ms);
}

function switches(v: unknown, at: string): Map<string, boolean> {
  const out = new Map<string, boolean>();
  if (v === undefined) return out;
  for (const [id, on] of Object.entries(obj(v, at))) {
    if (typeof on !== 'boolean') throw new Bad(`${at}.${id}: neither true nor false`);
    out.set(id, on);
  }
  return out;
}

/** The events, by the Monday their week starts on. The days stay inside that week: a save counts by the week. */
function events(v: unknown): Map<number, EventDays | null> {
  const out = new Map<number, EventDays | null>();
  if (v === undefined) return out;
  for (const [key, e] of Object.entries(obj(v, 'events'))) {
    const at = `events.${key}`;
    const mon = dayAt(key, at);
    if ((mon + 3) % 7) throw new Bad(`${at}: not a Monday`);
    const w = (mon + 3) / 7;
    if (e === true) continue; // on its own days
    if (e === false) {
      out.set(w, null);
      continue;
    }
    const { first, last } = obj(e, at);
    const from = dayAt(first, `${at}.first`);
    const to = dayAt(last, `${at}.last`) + 1;
    if (from < mon || to > mon + 7 || from >= to) throw new Bad(`${at}: not days of that week, in order`);
    out.set(w, { from, to });
  }
  return out;
}

/** The file read into switches; throws, saying what is wrong and where, when anything is not in order. */
export function parseRemote(v: unknown): Remote {
  const o = obj(v, 'the file');
  return {
    ads: switches(o.ads, 'ads'),
    products: switches(o.products, 'products'),
    depts: switches(o.depts, 'depts'),
    events: events(o.events),
  };
}

/** Fetch the switches and put them in place; false (and the built-in game) when that didn't work. Never rejects. */
export async function fetchRemote(): Promise<boolean> {
  const at = configUrl();
  if (!at || typeof fetch !== 'function') return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const stop = typeof AbortController === 'function' ? new AbortController() : null;
    const late = new Promise<never>((_, no) => {
      timer = setTimeout(() => {
        no(new Bad('late'));
        stop?.abort();
      }, TIMEOUT_MS);
    });
    const got = fetch(at, { signal: stop?.signal, credentials: 'omit' }).then((r) => {
      if (r.status !== 200) throw new Bad(`status ${r.status}`);
      return r.json() as Promise<unknown>;
    });
    setRemote(parseRemote(await Promise.race([got, late])));
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
