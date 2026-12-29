// The smoke test's runs and an engine's own, each in a process and a browser of its own, a few at a time: what
// ./check.mjs and ../webkit/check.mjs have in common (split out of the first in §3.3.265).
//
//   <dist> [--only own,smoke,<names>] [--shots dir] [--jobs 3]

import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks } from '../smoke/checks.mjs';
import { RUNS as SMOKE } from '../smoke/runs.mjs';

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? '' : (argv[i + 1] ?? '');
};
const DIR = resolve(argv[0] && !argv[0].startsWith('--') ? argv[0] : 'dist');
const SHOTS = flag('shots') ? resolve(flag('shots')) : '';

/** One run in this process, in one browser. */
async function one(name, { own, says, make }) {
  const shots = SHOTS && join(SHOTS, name);
  if (shots) mkdirSync(shots, { recursive: true });
  const b = make(DIR, name, shots);
  const c = new Checks(b, shots);
  try {
    await b.start();
    await { ...own, ...SMOKE }[name](b, c);
    await sleep(200);
    let once = 0;
    b.forgive(0, (e) => says[name]?.test(e) && !once++);
  } catch (e) {
    c.mark(`${name}: the run itself`, false, e instanceof Error ? e.message : String(e));
  }
  for (const w of new Set(b.warnings)) console.log(`warning ${w}`);
  for (const e of b.errors) console.log(`ERROR ${e}`);
  console.log(`${c.passed.length} checkpoints passed, ${c.failed.length} failed, ${b.errors.length} page errors`);
  await b.quit();
  return c.failed.length || b.errors.length ? 1 : 0;
}

/** Every run asked for, each in a process of its own, a few at a time; its words come out together. */
async function all(names, jobs, file) {
  const todo = [...names];
  const bad = [];
  let passed = 0;
  const worker = async () => {
    for (let name = todo.shift(); name; name = todo.shift()) {
      const t0 = Date.now();
      const args = [file, DIR, '--one', name, ...(SHOTS ? ['--shots', SHOTS] : [])];
      const p = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] });
      let out = '';
      p.stdout.on('data', (d) => {
        out += d;
      });
      const code = await new Promise((r) => p.on('close', r));
      if (code) bad.push(name);
      passed += Number(/(\d+) checkpoints passed/.exec(out)?.[1] ?? 0);
      console.log(`\n-- ${name} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n${out.trimEnd()}`);
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
  console.log(
    `\n${names.length} runs, ${passed} checkpoints passed${bad.length ? `; not through: ${bad.join(' ')}` : ''}`,
  );
  return bad.length ? 1 : 0;
}

/** `file`: the script to start again for each run. `own`: the engine's runs, by name. `says`: by run, what the engine
 *  logs once and is forgiven. `make(dir, name, shots)`: a browser for a run. Gives the exit code. */
export async function main(how) {
  if (flag('one')) return one(flag('one'), how);
  const all14 = Object.keys(SMOKE);
  const own = Object.keys(how.own);
  const only = (flag('only') || 'own,smoke').split(',');
  const names = only.flatMap((n) => (n === 'own' ? own : n === 'smoke' ? all14 : [n]));
  const wrong = names.filter((n) => !own.includes(n) && !all14.includes(n));
  if (wrong.length) {
    console.error(`no run called ${wrong.join(', ')} (own, smoke, ${[...own, ...all14].join(', ')})`);
    return 2;
  }
  return all(names, Number(flag('jobs')) || 3, how.file);
}
