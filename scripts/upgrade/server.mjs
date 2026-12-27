// §3.3.257: a collector of our own on this machine, and an ear in front of it that writes down every request a page
// makes and what it was answered. The headers go through untouched both ways, so a browser judges the answers
// (cross-origin and all) just as it does the real server's.

import { spawn } from 'node:child_process';
import { createServer, request } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer as createVite } from 'vite';
import { sleep } from '../smoke/browser.mjs';

const free = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

/** Run the server whose sources are under `root` (its `server/main.ts`), on a data folder of its own. */
export async function collector(root, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'upgrade-srv-'));
  const port = await free();
  let said = '';
  const child = spawn(process.execPath, [join('server', 'main.ts')], {
    cwd: resolve(root),
    env: { ...process.env, PORT: String(port), COLLECT_DIR: dir, EXPORT_TOKEN: 'local', ...env },
  });
  for (const out of [child.stdout, child.stderr]) out.on('data', (d) => (said += d));
  const heard = [];
  const ear = createServer((req, res) => {
    const parts = [];
    req.on('data', (d) => parts.push(d));
    req.on('end', () => {
      const row = { how: req.method, path: req.url, body: Buffer.concat(parts).toString(), status: 0 };
      heard.push(row);
      const on = request({ host: '127.0.0.1', port, path: req.url, method: req.method, headers: req.headers }, (r) => {
        row.status = r.statusCode;
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      });
      on.on('error', () => res.destroy());
      on.end(Buffer.concat(parts));
    });
  });
  await new Promise((ok) => ear.listen(0, '127.0.0.1', ok));
  const quit = async () => {
    ear.close();
    ear.closeAllConnections();
    const gone = new Promise((ok) => child.on('exit', ok));
    child.kill();
    await Promise.race([gone, sleep(3000)]);
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  };
  for (let i = 0; ; i++) {
    if (
      await fetch(`http://127.0.0.1:${port}/health`).then(
        () => true,
        () => false,
      )
    )
      break;
    if (i > 100 || child.exitCode !== null) {
      await quit();
      throw new Error(`the server under ${root} did not start: ${said.slice(-400)}`);
    }
    await sleep(100);
  }
  return {
    url: `http://127.0.0.1:${ear.address().port}`,
    heard,
    dir,
    said: () => said,
    /** Every batch the server wrote down. */
    kept() {
      if (!existsSync(dir)) return [];
      return readdirSync(dir)
        .filter((f) => /^events-.*\.ndjson$/.test(f))
        .flatMap((f) =>
          readFileSync(join(dir, f), 'utf8')
            .split('\n')
            .filter(Boolean)
            .map((l) => JSON.parse(l)),
        );
    },
    quit,
  };
}

/** Today's daily run by the bot of the version whose sources are under `root`: a ghost as that version keeps one. */
export async function dailyRun(root) {
  const v = await createVite({
    root: resolve(root),
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    return (await v.ssrLoadModule('/scripts/dailyRide.ts')).rideDaily(Math.floor(Date.now() / 86_400_000));
  } finally {
    await v.close();
  }
}

/** Two names of r65's over 24 letters, which no version of the server takes: the game has shorter ones since §3.3.219. */
const TOO_LONG = ['memory_measurement_supported', 'unhandled_rejection_count'];

/** What a client sent that the server did not write down as it was: batches missing, events short, fields gone. */
export function unkept(heard, kept) {
  const out = [];
  const key = (b) => `${b.sid} ${b.n}`;
  const have = new Map(kept.map((b) => [key(b), b]));
  for (const { path, body } of heard.filter((r) => r.how === 'POST' && r.path === '/c')) {
    const sent = JSON.parse(body);
    const got = have.get(key(sent));
    if (!got) {
      out.push(`${path} ${key(sent)}: not kept`);
      continue;
    }
    for (const ev of sent.evs) {
      const g = got.evs.find((x) => x.i === ev.i && x.e === ev.e);
      if (!g) out.push(`${ev.e} #${ev.i}: not kept`);
      else
        for (const [k, v] of Object.entries(ev.d ?? {}))
          if (!TOO_LONG.includes(k) && !Object.is(g.d?.[k], v))
            out.push(`${ev.e}.${k}: ${JSON.stringify(v).slice(0, 80)}`);
    }
  }
  return out;
}
