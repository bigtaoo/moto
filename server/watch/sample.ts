// P14: a made-up week of the collector's files, for the watcher's tests and the restore drill. Nobody in here
// is real. Two known errors run through the days before; the last day has a new one, saves that could not be
// written, slow frames, and an error whose words carry what a mail must never show.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

type Report = Record<string, string | number>;
const DAY_MS = 86_400_000;
export const dayBefore = (day: string, n: number): string =>
  new Date(Date.parse(day) - n * DAY_MS).toISOString().slice(0, 10);

/** One stored batch: `who` at `hour` (UTC) with these reports, or just playing. A report's `stack` goes as an event
 *  of its own behind it, as the game sends it (src/errStack.ts). */
export function batch(day: string, hour: number, who: string, reports: Report[] = []): string {
  const evs = reports.length
    ? reports.flatMap(({ stack, ...d }, i) => {
        const n = i + 1;
        const ev = (e: string, own: Report) => ({ e, i: e === 'error_stack' ? 50 + i : i, s: 9, t: 5, d: own });
        const report = ev('error_report', { ...d, n });
        return stack ? [report, ev('error_stack', { kind: d.kind, n, stack })] : [report];
      })
    : [{ e: 'load', i: 0, s: 1, t: 1 }];
  const rt = Date.parse(day) + hour * 3_600_000;
  return `${JSON.stringify({ sid: `sess${who}xyz`, v: '0.3.1', uid: `player${who}xyz`, n: 0, t: 1, evs, rt, c: 'DE' })}\n`;
}

/** Fills `dir` with eight days, the last of them `day`. */
export function sampleWeek(dir: string, day: string): void {
  mkdirSync(join(dir, 'ghosts', 'v58'), { recursive: true });
  for (let n = 7; n >= 1; n--) {
    const d = dayBefore(day, n);
    let out = '';
    for (let p = 0; p < 20; p++) out += batch(d, p, `${n}${p}`, p === 3 ? [{ kind: 'lazy_load', what: 'garage' }] : []);
    out += batch(d, 21, 'slow', [{ kind: 'stall', ms: 1200 }]);
    writeFileSync(join(dir, `events-${d}.ndjson`), out);
  }
  const bad = { kind: 'js_error', msg: "Cannot read properties of undefined (reading 'gear')", at: 'app-x.js:1:2345' };
  const deep = { ...bad, stack: 'app-x.js:1:2345 < open garage-y.js:1:77 < onclick ?:3:4' };
  const leak = 'player2xyz at https://evil.example/a?b=c <tom@example.com> id 9f8e7d6c5b4a';
  let out = '';
  for (let p = 0; p < 12; p++) out += batch(day, p, String(p));
  out += batch(day, 12, '1', [deep]) + batch(day, 13, '2', [bad, bad]) + batch(day, 14, '3', [bad]);
  out += batch(day, 14, '2', [{ kind: 'unhandled_rejection', msg: leak }]);
  // an old build says only that the write failed; X01's says which copy
  out += batch(day, 15, '4', [{ kind: 'save_write' }]);
  out += batch(day, 15, '5', [
    { kind: 'save_write', what: 'save' },
    { kind: 'save_write', what: 'bak' },
  ]);
  out +=
    batch(day, 16, '6', [{ kind: 'lazy_load', what: 'garage' }]) + batch(day, 16, '7', [{ kind: 'stall', ms: 900 }]);
  writeFileSync(join(dir, `events-${day}.ndjson`), out);
  writeFileSync(join(dir, 'ghosts', 'v58', `${day}.json`), '[{"uid":"player1xyz","s":4200,"g":"abc","t":1}]');
  writeFileSync(join(dir, 'config.json'), '{"off":[]}');
}
