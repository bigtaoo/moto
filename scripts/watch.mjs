// P14: sets up the watcher (server/watch/, wrangler/watch.jsonc) and fetches its backups. Run by the owner,
// signed in to Cloudflare (`npx wrangler login`); nothing in CI calls it.
//
//   node scripts/watch.mjs setup                  bucket, deploy, then wrangler asks for the two secrets
//   node scripts/watch.mjs deploy                 the code alone, after a change to server/watch/
//   node scripts/watch.mjs fetch DIR [FROM] [TO]  the backups of those days (default: the last 30) into DIR
//
// The secrets are typed into wrangler's own prompt: they pass through neither this script nor the shell's history.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CONFIG = 'wrangler/watch.jsonc';
const BUCKET = 'dummy-brawl-backups';
/** The version ci.yml deploys the web build with. */
const WRANGLER = 'wrangler@4.118.0';
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Runs wrangler in this terminal. `quiet` keeps what it says, for the caller to read. */
function wrangler(args, { quiet = false } = {}) {
  // a shell, because npx is npx.cmd on Windows; every argument is one of ours or checked below
  const r = spawnSync(['npx', '-y', WRANGLER, ...args].map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' '), {
    cwd: ROOT,
    shell: true,
    stdio: quiet ? 'pipe' : 'inherit',
    encoding: 'utf8',
  });
  return { ok: r.status === 0, said: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function must(what, args) {
  console.log(`\n== ${what}`);
  if (!wrangler(args).ok) {
    console.error(
      `\nStopped at: ${what}. Fix what wrangler says above and run this again: steps already done are safe to repeat.`,
    );
    process.exit(1);
  }
}

function deploy() {
  // the mails tell the time where the owner is, and the repository does not say where that is
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  must('deploy the watcher', ['deploy', '-c', CONFIG, '--var', `ZONE:${zone}`]);
}

function setup() {
  console.log('== the private bucket');
  const made = wrangler(['r2', 'bucket', 'create', BUCKET], { quiet: true });
  if (!made.ok && !/already (exists|own)/i.test(made.said)) {
    console.error(made.said);
    console.error('No bucket. If it says R2 is not enabled: turn R2 on in the dashboard first, then run this again.');
    process.exit(1);
  }
  console.log(made.ok ? `made ${BUCKET}` : `${BUCKET} is there already`);
  deploy();
  must('the address the mails go to (type it, then Enter)', ['secret', 'put', 'ALERT_TO', '-c', CONFIG]);
  must('DX_EXPORT_TOKEN, as in the .env on the box (paste it, then Enter)', [
    'secret',
    'put',
    'EXPORT_TOKEN',
    '-c',
    CONFIG,
  ]);
  console.log(
    '\nDone. The first digest comes within a quarter of an hour, or at 06:10 UTC if that is still to come today.',
  );
}

function fetchDays(dir, from, to) {
  const ago = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  const first = from ?? ago(30);
  const last = to ?? ago(1);
  if (!dir || !DAY.test(first) || !DAY.test(last)) {
    console.error('node scripts/watch.mjs fetch DIR [YYYY-MM-DD] [YYYY-MM-DD]');
    process.exit(2);
  }
  mkdirSync(dir, { recursive: true });
  let got = 0;
  for (let t = Date.parse(first); t <= Date.parse(last); t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    const file = join(resolve(dir), `${day}.tar.gz`);
    if (existsSync(file)) continue;
    const r = wrangler(['r2', 'object', 'get', `${BUCKET}/day/${day}.tar.gz`, '--file', file, '--remote'], {
      quiet: true,
    });
    if (r.ok) {
      got++;
      console.log(`${day} fetched`);
    } else {
      rmSync(file, { force: true });
      if (!/does not exist|not found|no such/i.test(r.said)) {
        console.error(r.said);
        process.exit(1);
      }
      console.log(`${day} has no backup`);
    }
  }
  console.log(`${got} day(s) in ${dir}. They hold players' anonymous ids: delete them when the restore is done.`);
}

const [what, ...rest] = process.argv.slice(2);
if (what === 'setup') setup();
else if (what === 'deploy') deploy();
else if (what === 'fetch') fetchDays(...rest);
else {
  console.error('node scripts/watch.mjs setup | deploy | fetch DIR [FROM] [TO]');
  process.exit(2);
}
