// The newcomers' report (P03), in one command: how far the first session gets, who comes back, what is raced.
// What it says and whom it leaves out is scripts/telemetry-newcomers.ts; this finds the data and prints it.
//
// Usage:
//   npx tsx scripts/telemetry-report.ts                          everything scripts/telemetry-pull.ts brought down
//   npx tsx scripts/telemetry-report.ts --from 2026-12-25        the newcomers since that day (`--to` for a last one)
//   npx tsx scripts/telemetry-report.ts <file or folder> ...     that data instead: the collector's .ndjson, or pages
//                                                                of Playgama's session facts (.json, .txt)
//   npx tsx scripts/telemetry-report.ts --brief                  without the line per player
//   npx tsx scripts/telemetry-report.ts --ids                    with session ids, for telemetry:trace -- keep it here
//
// Ours are left out by the ids in telemetry-archive/ours.txt, one a line, `#` for a remark. The folder is not in the
// repository and the list must not be: an id in it is a player's.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fromFacts, type FactPage, type Hosted } from './telemetry-facts.ts';
import { report } from './telemetry-newcomers.ts';
import { sessions } from './telemetry-read.ts';

const HOME = 'telemetry-archive';
const args = process.argv.slice(2);
const WITH_VALUE = ['--from', '--to'];
const flag = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i < 0 ? undefined : args[i + 1];
};
const stop = (why: string): never => {
  console.error(why);
  process.exit(2);
};

const day = (name: string): string | undefined => {
  const d = flag(name);
  if (args.includes(name) && !/^\d{4}-\d{2}-\d{2}$/.test(d ?? '')) stop(`${name} 后面要跟一个日子，像 2026-12-25`);
  return d;
};
const paths = args.filter((a, i) => !a.startsWith('--') && !WITH_VALUE.includes(args[i - 1]));
const odd = args.find((a) => a.startsWith('--') && ![...WITH_VALUE, '--ids', '--brief'].includes(a));
if (odd) stop(`不认识 ${odd}`);

const from = paths.length ? paths : [join(HOME, 'self')];
const files = from.flatMap((p) => {
  if (!existsSync(p)) return stop(`没有 ${p}：先跑 npm run telemetry:pull，或者写上数据在哪`);
  return statSync(p).isDirectory()
    ? readdirSync(p)
        .sort()
        .map((f) => join(p, f))
    : [p];
});
const lines = files.filter((f) => f.endsWith('.ndjson'));
const pages = files.filter((f) => /\.(json|txt)$/.test(f));
// The same events go to both: read together, everybody would be there twice under two names.
if (lines.length && pages.length) stop('收集器的 .ndjson 和 Playgama 的 .json 是同一批人，一次只能读一种');

const all: Hosted[] = pages.length
  ? pages.flatMap((f) => fromFacts(JSON.parse(readFileSync(f, 'utf8')) as FactPage))
  : sessions(lines.flatMap((f) => readFileSync(f, 'utf8').split('\n')));
// two pages asked for with days in common hold the same sessions
const once = [...new Map(all.map((s) => [s.sid, s])).values()];

const own = join(HOME, 'ours.txt');
const list = existsSync(own)
  ? readFileSync(own, 'utf8')
      .split('\n')
      .map((l) => l.split('#')[0].trim())
      .filter(Boolean)
  : [];

console.log(
  report(once, {
    from: day('--from'),
    to: day('--to'),
    list: new Set(list),
    ids: args.includes('--ids'),
    brief: args.includes('--brief'),
  }),
);
