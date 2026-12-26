// P14: when something is wrong, and when it is over. No network, no clock and no mail in here: worker.ts looks,
// this file judges, and rules.test.ts walks it through whole incidents.
import type { Status } from '../ops.ts';

/** Three tries half a minute apart: a deploy restarts the tunnel with the collector, which takes 40 s or so, and
 *  that is not an outage. At worst the minute until the next look, 3 x 2 x 8 s of waiting and 60 s between: under
 *  three minutes from the stop to the mail (worker.test.ts). */
export const TRIES = 3;
export const PAUSE = 30_000;
export const TIMEOUT = 8_000;
/** Same as the live files (server/index.ts KEEP_DAYS): a copy that outlived them would keep what they promise to drop. */
export const KEEP_DAYS = 430;

export type FaultName = 'down' | 'disk' | 'errors';
export const FAULTS: FaultName[] = ['down', 'disk', 'errors'];

/** What one round of looking found. */
export type Look =
  | { up: false; why: string }
  /** `status` is missing when the box has no ops.ts yet or the token is wrong; `room` is /health's own word. */
  | { up: true; status?: Status; room?: string };

export interface Fault {
  since: number;
  why: string;
  /** The mail about it went out. Until then every minute tries again. */
  told: boolean;
  /** Good again since; the all-clear waits until it has stayed good for `calm`. */
  okSince?: number;
}
export interface Incident {
  name: FaultName;
  from: number;
  to: number;
}
export interface Watching {
  faults: Partial<Record<FaultName, Fault>>;
  /** Faults that ended, for the digest and for `calm`. A day is kept. */
  log: Incident[];
}

export type News =
  | { kind: 'fault'; name: FaultName; why: string; since: number }
  | { kind: 'over'; name: FaultName; since: number; until: number };

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const GB = 1024 ** 3;
/** Under a tenth free is low; a fault ends at an eighth, so a disk sitting on the line sends one mail, not ten. */
const DISK = { low: 0.1, ok: 0.125 };
/** The error rate: at least this many people, this share of those who came, and this many times the usual share.
 *  Three people, because 30-60 come a day and six hours hold about ten; one player's broken browser is not a rise. */
const RATE = { people: 3, share: 0.25, times: 3, ok: 0.15 };
/** Good for this long before "it is over" is sent. */
const CALM: Record<FaultName, number> = { down: 3 * MIN, disk: 10 * MIN, errors: 30 * MIN };
const CALM_MAX = 4 * 60 * MIN;

/** Each fault's state now: a reason when it is wrong, null when it is fine, undefined when nobody can tell. */
export function judge(look: Look, open: Watching['faults']): Record<FaultName, string | null | undefined> {
  if (!look.up) return { down: look.why, disk: undefined, errors: undefined };
  const s = look.status;
  if (!s) return { down: null, disk: look.room ?? (open.disk ? undefined : null), errors: undefined };
  const share = s.disk.total > 0 ? s.disk.free / s.disk.total : 1;
  const left = `磁盘只剩 ${(s.disk.free / GB).toFixed(1)} GB，占 ${Math.floor(share * 100)}%`;
  let disk: string | null = null;
  if (!s.writable) disk = '数据文件夹写不进去，新的遥测和幽灵都存不下来';
  else if (look.room) disk = look.room;
  else if (share < (open.disk ? DISK.ok : DISK.low)) disk = left;
  return { down: null, disk, errors: rate(s, !!open.errors) };
}

function rate({ recent, base }: Status, open: boolean): string | null {
  if (!recent.people) return null;
  const share = recent.hurt / recent.people;
  const usual = base.people ? base.hurt / base.people : 0;
  if (open) {
    // over when it is no longer much of anything, or no more than the days before had anyway
    if (share < RATE.ok || recent.hurt < 2 || share <= usual * 1.5) return null;
  } else if (recent.hurt < RATE.people || share < RATE.share || share < usual * RATE.times) return null;
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const top = recent.top.length ? `\n最多的几种：\n${recent.top.map((t) => `  ${t} 人`).join('\n')}` : '';
  return `最近 ${recent.hours} 小时来了 ${recent.people} 人，${recent.hurt} 人碰到错误（${pct(share)}，平时 ${pct(usual)}）${top}`;
}

/** How long it has to stay good. Doubles with each time it already broke and mended within a day, so something
 *  going up and down all night becomes one long fault and not a mail every five minutes. */
function calm(name: FaultName, log: Incident[], now: number): number {
  const times = log.filter((i) => i.name === name && now - i.to < DAY).length;
  return Math.min(CALM[name] * 2 ** times, CALM_MAX);
}

/**
 * One round. `tell` sends a mail and throws when it could not; a fault counts as told only after it went out,
 * so a mail that failed is tried again next minute and one that went is never sent twice.
 */
export async function step(
  was: Watching,
  look: Look,
  now: number,
  tell: (news: News) => Promise<void>,
): Promise<{ next: Watching; failed: unknown[] }> {
  const next: Watching = { faults: { ...was.faults }, log: was.log.filter((i) => now - i.to < DAY) };
  const failed: unknown[] = [];
  const state = judge(look, was.faults);
  for (const name of FAULTS) {
    const bad = state[name];
    if (bad === undefined) continue;
    let f = next.faults[name];
    if (bad !== null) {
      f = f ? { ...f, okSince: undefined } : { since: now, why: bad, told: false };
      if (!f.told) {
        f.why = bad;
        try {
          await tell({ kind: 'fault', name, why: bad, since: f.since });
          f.told = true;
        } catch (e) {
          failed.push(e);
        }
      }
      next.faults[name] = f;
    } else if (f) {
      f = { ...f, okSince: f.okSince ?? now };
      next.faults[name] = f;
      if (now - (f.okSince ?? now) < calm(name, next.log, now)) continue;
      try {
        // a fault nobody was told of (the mail never got out) ends without one; the digest still lists it
        if (f.told) await tell({ kind: 'over', name, since: f.since, until: f.okSince ?? now });
        delete next.faults[name];
        next.log.push({ name, from: f.since, to: now });
      } catch (e) {
        failed.push(e);
      }
    }
  }
  return { next, failed };
}
