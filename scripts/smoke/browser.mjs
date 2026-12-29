// The smoke test's browser (T03 split it out of scripts/smoke.mjs): the built game served from a local
// port, a headless Chrome on its own throwaway profile, and the debugging socket that drives it. Every page
// error lands in `errors`; each run loads the game afresh with its own save through `open`.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { shim } from './shim.mjs';

const CHROMES = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

export const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};

/** The Bridge and the collector never reach the network: the game must stand without both. */
export const OFFLINE = ['*bridge.playgama.com*', '*dx.gamestao.com*'];
/** §3.3.272: the same for whatever `OFFLINE` does not see (a socket, a worker, a page on its way out): no such name. */
const NOWHERE = 'MAP bridge.playgama.com ~NOTFOUND, MAP dx.gamestao.com ~NOTFOUND';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A failed evaluate that only means the page is between documents, not that something in it threw. */
export const between = (e) =>
  /context|navigat|target closed|session closed/i.test(e instanceof Error ? e.message : String(e));

export class Browser {
  /** Everything that went wrong in the page: uncaught throws and rejections, console.error, and our own
   *  origin's failed loads (a missing chunk). The blocked Bridge and collector are not ours. */
  errors = [];
  /** The addresses the network refused because `block` said to (the Bridge and the collector among them). */
  refused = [];
  /** S216: every script asked of our server, in order: `{ name, at }`, `at` in ms. Emptied by whoever counts. X02:
   *  `mark` is what stood behind a `?`, which only a check's own request has. */
  asked = [];
  /** S216: answer every script this many ms late. */
  delay = 0;
  /** S216: a script whose name matches is never answered, until `release`. */
  hold = null;
  #held = [];
  ws = null;
  origin = '';
  #server = null;
  #chrome = null;
  #profile = '';
  #nextId = 0;
  #waiting = new Map();
  #script = null;
  #runs = 0;
  #urls = new Map();

  /** `scrollbars`: draw them (T06, §3.3.123): a desktop check of what fits must see the bar a desktop
   *  window really has, which `--hide-scrollbars` takes away. */
  constructor(dir, w, h, { scrollbars = false } = {}) {
    this.dir = dir;
    this.w = w;
    this.h = h;
    this.scrollbars = scrollbars;
  }

  /** Serve `dir`, start Chrome and connect to it. Throws (with Chrome and its profile cleaned up by `quit`). */
  async start() {
    const chromePath = CHROMES.find((p) => p && existsSync(p));
    if (!chromePath) throw new Error('no Chrome found (set CHROME=)');
    const dir = this.dir;
    this.#server = createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
      const path = join(dir, rel);
      if (!path.startsWith(dir) || !existsSync(path)) {
        res.writeHead(404).end();
        return;
      }
      const send = () => {
        res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
        createReadStream(path).pipe(res);
      };
      if (extname(path) !== '.js') return send();
      const name = rel.slice(rel.lastIndexOf('/') + 1);
      this.asked.push({ name, at: Date.now(), mark: (req.url || '').split('?')[1] });
      if (this.hold?.test(name)) this.#held.push(send);
      else if (this.delay) setTimeout(send, this.delay);
      else send();
    });
    await new Promise((r) => this.#server.listen(0, '127.0.0.1', r));
    this.origin = `http://127.0.0.1:${this.#server.address().port}`;
    this.#profile = mkdtempSync(join(tmpdir(), 'smoke-'));
    const linux = process.platform === 'linux';
    this.#chrome = spawn(
      chromePath,
      [
        '--headless=new',
        '--remote-debugging-port=0',
        `--user-data-dir=${this.#profile}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--mute-audio',
        `--host-resolver-rules=${NOWHERE}`,
        ...(this.scrollbars ? [] : ['--hide-scrollbars']),
        `--window-size=${this.w},${this.h}`,
        '--force-device-scale-factor=1',
        '--autoplay-policy=no-user-gesture-required',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
        '--enable-unsafe-swiftshader',
        process.platform === 'win32' ? '--use-angle=d3d11' : '--use-angle=swiftshader',
        ...(linux ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
        'about:blank',
      ],
      { stdio: 'ignore' },
    );
    const port = await this.#debugPort();
    const json = async (path) => {
      for (let i = 0; i < 100; i++) {
        try {
          return await (await fetch(`http://127.0.0.1:${port}${path}`)).json();
        } catch {
          await sleep(100);
        }
      }
      throw new Error('Chrome never answered on the debugging port');
    };
    const target = (await json('/json/list')).find((t) => t.type === 'page');
    if (!target) throw new Error('Chrome opened no page to drive');
    this.ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r, j) => {
      this.ws.onopen = r;
      this.ws.onerror = () => j(new Error('the debugging socket would not open'));
    });
    this.ws.onmessage = (e) => this.#message(JSON.parse(e.data));
    await this.cdp('Page.enable');
    await this.cdp('Runtime.enable');
    await this.cdp('Log.enable');
    await this.cdp('Network.enable');
    await this.block([]);
  }

  /** Chrome's debugging port, once it has written it. */
  async #debugPort() {
    const portFile = join(this.#profile, 'DevToolsActivePort');
    for (let i = 0; i < 400; i++) {
      if (this.#chrome.exitCode !== null)
        throw new Error(`Chrome exited (${this.#chrome.exitCode}) without opening a debugging port`);
      try {
        const p = Number(readFileSync(portFile, 'utf8').split('\n')[0]);
        if (p) return p;
      } catch {
        /* not written yet */
      }
      await sleep(50);
    }
    throw new Error('Chrome never wrote DevToolsActivePort');
  }

  #message(m) {
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      this.errors.push(`uncaught: ${d.exception?.description ?? d.text}`);
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      this.errors.push(`console.error: ${m.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ')}`);
    } else if (
      m.method === 'Log.entryAdded' &&
      m.params.entry.level === 'error' &&
      String(m.params.entry.url ?? '').startsWith(this.origin)
    ) {
      this.errors.push(`log: ${m.params.entry.text} (${m.params.entry.url})`);
    }
    if (m.method === 'Network.requestWillBeSent') this.#urls.set(m.params.requestId, m.params.request.url);
    else if (m.method === 'Network.loadingFailed' && m.params.blockedReason)
      this.refused.push(this.#urls.get(m.params.requestId) ?? '');
    const w = this.#waiting.get(m.id);
    if (!w) return;
    this.#waiting.delete(m.id);
    m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result);
  }

  cdp(method, params = {}) {
    return new Promise((res, rej) => {
      const id = ++this.#nextId;
      this.#waiting.set(id, { resolve: res, reject: rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const r = await this.cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails)
      throw new Error(`in the page: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  }

  /** Keep the Bridge and the collector off the network, and `more` besides (a chunk, to see it fail). */
  block(more) {
    return this.cdp('Network.setBlockedURLs', { urls: [...OFFLINE, ...more] });
  }

  /** S216: answer what `hold` kept back, and hold nothing more. */
  release() {
    this.hold = null;
    for (const send of this.#held.splice(0)) send();
  }

  /**
   * Load the game at `query` with `save` (a JSON string, or null for a new player) seeded into its storage
   * once: a reload inside the same run keeps what the game itself wrote since. `save` undefined: the same
   * run, its storage as the game left it, at another address. `view` sizes the page.
   */
  async open(query, save, view = {}) {
    const { w = this.w, h = this.h, mobile = false } = view;
    await this.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
    await this.cdp(
      'Emulation.setTouchEmulationEnabled',
      mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false },
    );
    if (this.#script) await this.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: this.#script });
    const { identifier } = await this.cdp('Page.addScriptToEvaluateOnNewDocument', {
      source: shim(save ?? null, `run${save === undefined ? this.#runs : ++this.#runs}`),
    });
    this.#script = identifier;
    await this.cdp('Page.navigate', { url: `${this.origin}/?${query}` });
  }

  /** Drop the errors from `from` on that `expected` says a run caused on purpose; how many it dropped. */
  forgive(from, expected) {
    const kept = this.errors.slice(from).filter((e) => !expected(e));
    const n = this.errors.length - from - kept.length;
    this.errors.splice(from, this.errors.length - from, ...kept);
    return n;
  }

  /** Shut everything down. */
  async quit() {
    try {
      this.ws?.close();
    } catch {
      /* already gone */
    }
    this.#server?.close();
    const chrome = this.#chrome;
    if (chrome) {
      chrome.kill();
      // P06: on a loaded Windows machine a killed Chrome can stay "exiting" for good, held by the graphics driver
      if (chrome.exitCode === null) await Promise.race([new Promise((r) => chrome.on('exit', r)), sleep(5000)]);
    }
    // Chrome's child processes hold files in the profile for a moment after it has gone. Not `rmSync`: on
    // Windows Node 26's gives up on the first EPERM whatever `maxRetries` says, and runs left ~40 MB behind.
    try {
      if (this.#profile) await rm(this.#profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    } catch (e) {
      console.warn(`the Chrome profile is still there (${e.code ?? e.message}): ${this.#profile}`);
    }
  }
}
