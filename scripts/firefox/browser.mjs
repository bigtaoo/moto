// F01 (§3.3.253): a real Firefox for the checks that were only ever run in Chrome. The built game served from a
// local port, a headless Firefox on a profile made for this run and thrown away after it, and Firefox's own WebDriver
// BiDi socket to drive it: no npm package. It answers to the same names as scripts/smoke/browser.mjs (`open`,
// `evaluate`, `block`, `hold` ... and the few `cdp` calls the smoke test makes, put into BiDi), so the smoke test's
// runs go through it as they are.
//
// The person's own Firefox is never touched: `-profile` on a fresh directory with `-no-remote` is a browser apart, and
// `quit` ends the process this file started, by the number Firefox itself gives for it.

import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { sleep, TYPES } from '../smoke/browser.mjs';
import { shim } from '../smoke/shim.mjs';

const FIREFOXES = [
  process.env.FIREFOX,
  'C:/Program Files/Mozilla Firefox/firefox.exe',
  'C:/Program Files (x86)/Mozilla Firefox/firefox.exe',
  '/usr/bin/firefox',
  '/Applications/Firefox.app/Contents/MacOS/firefox',
];

/** Quiet, silent and alone: no sound out of the speakers, no first-run page, no update, nothing sent home. Autoplay is
 *  left as a player has it: sound starts at a click or not at all. */
const PREFS = {
  'media.volume_scale': '0.0',
  'browser.shell.checkDefaultBrowser': false,
  'browser.startup.homepage_override.mstone': 'ignore',
  'browser.aboutwelcome.enabled': false,
  'app.update.enabled': false,
  'app.normandy.enabled': false,
  'datareporting.policy.dataSubmissionEnabled': false,
  'datareporting.healthreport.uploadEnabled': false,
  'toolkit.telemetry.server': '',
  'network.captive-portal-service.enabled': false,
  'network.connectivity-service.enabled': false,
  'browser.safebrowsing.malware.enabled': false,
  'browser.safebrowsing.phishing.enabled': false,
};

/** The hosts that never reach the network, as in the smoke test. The Bridge is refused; the collector is answered here,
 *  with what the real one says (the smoke test's shim takes its calls before they get that far). */
const BRIDGE = 'bridge.playgama.com';
const COLLECTOR = 'dx.gamestao.com';

const globRe = (g) => new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);

/** A value as BiDi writes it, back to a plain one. */
function plain(v) {
  if (v.type === 'number') return typeof v.value === 'string' ? Number(v.value) : v.value;
  if (v.type === 'array' || v.type === 'nodelist' || v.type === 'htmlcollection') return (v.value ?? []).map(plain);
  if (v.type === 'object') return Object.fromEntries((v.value ?? []).map(([k, x]) => [k, plain(x)]));
  if (v.type === 'null') return null;
  return v.value;
}

export class Firefox {
  /** As in the smoke test's Browser. */
  errors = [];
  /** Every console warning: read by a person, not judged. */
  warnings = [];
  /** The addresses refused because `block` said to. */
  refused = [];
  asked = [];
  delay = 0;
  hold = null;
  /** How our server refuses what `block` names: the connection dropped, or a status (503). */
  how = 'drop';
  /** What the game sent its collector, event by event. */
  sent = [];
  #held = [];
  #blocked = [];
  #server = null;
  #proc = null;
  #pid = 0;
  #profile = '';
  #ws = null;
  #nextId = 0;
  #waiting = new Map();
  #script = null;
  #runs = 0;
  #tab = '';
  ctx = '';
  origin = '';
  version = '';

  /** `prefs`: more of Firefox's settings, for a check about them. */
  constructor(dir, w, h, { prefs = {} } = {}) {
    this.dir = dir;
    this.w = w;
    this.h = h;
    this.prefs = prefs;
  }

  async start() {
    const exe = FIREFOXES.find((p) => p && existsSync(p));
    if (!exe) throw new Error('no Firefox found (set FIREFOX=)');
    await this.#serve();
    this.#profile = mkdtempSync(join(tmpdir(), 'fx-smoke-'));
    const prefs = Object.entries({ ...PREFS, ...this.prefs });
    writeFileSync(
      join(this.#profile, 'user.js'),
      prefs.map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});\n`).join(''),
    );
    this.#proc = spawn(
      exe,
      [
        '--headless',
        '--no-remote',
        '--wait-for-browser',
        '--remote-debugging-port=0',
        '--profile',
        this.#profile,
        `--width=${this.w}`,
        `--height=${this.h}`,
        'about:blank',
      ],
      { stdio: 'ignore' },
    );
    this.#ws = new WebSocket(`ws://127.0.0.1:${await this.#port()}/session`);
    await new Promise((r, j) => {
      this.#ws.onopen = r;
      this.#ws.onerror = () => j(new Error('the BiDi socket would not open'));
    });
    this.#ws.onmessage = (e) => this.#message(JSON.parse(e.data));
    const { capabilities } = await this.bidi('session.new', { capabilities: {} });
    this.#pid = capabilities['moz:processID'];
    this.version = capabilities.browserVersion;
    // the tab a headless Firefox begins with never has the keyboard (`document.hasFocus()`); one opened after it has
    this.ctx = (await this.bidi('browsingContext.create', { type: 'tab' })).context;
    await this.bidi('browsingContext.activate', { context: this.ctx });
    this.#tab = this.ctx;
    await this.bidi('session.subscribe', {
      events: ['log.entryAdded', 'network.beforeRequestSent', 'network.responseCompleted', 'network.fetchError'],
    });
    await this.bidi('network.addDataCollector', { dataTypes: ['request'], maxEncodedDataSize: 1_000_000 });
    for (const hostname of [BRIDGE, COLLECTOR])
      await this.bidi('network.addIntercept', {
        phases: ['beforeRequestSent'],
        urlPatterns: [{ type: 'pattern', hostname }],
      });
  }

  async #serve() {
    const dir = this.dir;
    this.#server = createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
      if (rel === 'favicon.ico') return void res.writeHead(204).end();
      if (rel === 'blank' || rel === 'host')
        return void res
          .writeHead(200, { 'content-type': 'text/html' })
          .end(rel === 'host' ? this.#host() : '<!doctype html>');
      const path = join(dir, rel);
      if (!path.startsWith(dir) || !existsSync(path)) return void res.writeHead(404).end();
      const send = () => {
        res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
        createReadStream(path).pipe(res);
      };
      if (extname(path) !== '.js') return send();
      const name = rel.slice(rel.lastIndexOf('/') + 1);
      this.asked.push({ name, at: Date.now(), mark: (req.url || '').split('?')[1] });
      const url = `${this.origin}${req.url}`;
      if (this.#blocked.some((g) => g.test(url))) {
        this.refused.push(url);
        if (this.how === 'drop') req.socket.destroy();
        else res.writeHead(this.how).end();
      } else if (this.hold?.test(name)) this.#held.push(send);
      else if (this.delay) setTimeout(send, this.delay);
      else send();
    });
    await new Promise((r) => this.#server.listen(0, '127.0.0.1', r));
    this.origin = `http://127.0.0.1:${this.#server.address().port}`;
  }

  /** A portal's page: the game in a frame of another site (127.0.0.1 is one to `localhost`), with what a portal allows it. */
  #host() {
    return `<!doctype html><title>host</title><body style="margin:0"><input id="search" autofocus>
      <iframe src="${this.origin}/blank" allow="autoplay; fullscreen; gamepad" style="display:block;border:0;width:1200px;height:660px"></iframe>`;
  }

  /** The portal's page: our server by its other name, so that the game in its frame is another site's. */
  get portal() {
    return this.origin.replace('127.0.0.1', 'localhost');
  }

  /** To the portal's page: every call after this one is to the frame in it. */
  async toHost() {
    this.ctx = this.#tab;
    await this.go('/host', this.portal);
    for (let i = 0; i < 200; i++) {
      const [{ children }] = (await this.bidi('browsingContext.getTree', { root: this.#tab })).contexts;
      this.ctx = children[0]?.context ?? this.#tab;
      if (children[0]?.url.startsWith(this.origin)) return;
      await sleep(25);
    }
    throw new Error("the portal's frame never came");
  }

  /** The port Firefox chose, once it has written it into its profile. */
  async #port() {
    for (let i = 0; i < 600; i++) {
      if (this.#proc.exitCode !== null) throw new Error(`Firefox exited (${this.#proc.exitCode}) at its start`);
      try {
        return JSON.parse(readFileSync(join(this.#profile, 'WebDriverBiDiServer.json'), 'utf8')).ws_port;
      } catch {
        await sleep(50);
      }
    }
    throw new Error('Firefox never opened its debugging port');
  }

  #message(m) {
    if (m.type === 'event') return this.#event(m.method, m.params);
    const w = this.#waiting.get(m.id);
    if (!w) return;
    this.#waiting.delete(m.id);
    m.type === 'error' ? w.reject(new Error(`${m.error}: ${m.message}`)) : w.resolve(m.result);
  }

  #event(method, p) {
    if (method === 'log.entryAdded') {
      const say = `${p.type === 'javascript' ? 'uncaught' : `console.${p.method ?? p.level}`}: ${p.text}`;
      if (p.level === 'error') this.errors.push(say);
      else if (p.level === 'warn') this.warnings.push(say);
      return;
    }
    const url = p.request?.url ?? '';
    if (method === 'network.beforeRequestSent') {
      if (!p.isBlocked) return;
      if (new URL(url).hostname === COLLECTOR) return void this.#collect(p.request);
      this.refused.push(url);
      void this.bidi('network.failRequest', { request: p.request.request }).catch(() => {});
    } else if (url.startsWith(this.origin) || url.startsWith(this.portal)) {
      // the words Chrome's log has for it, which the runs that refuse something on purpose know
      if (method === 'network.fetchError' && !/ABORTED/.test(p.errorText))
        this.errors.push(`log: Failed to load resource: ${p.errorText} (${url})`);
      else if (method === 'network.responseCompleted' && p.response.status >= 400)
        this.errors.push(`log: Failed to load resource: ${p.response.status} (${url})`);
    }
  }

  /** A batch for the collector: read, and answered as the server does. */
  async #collect({ request, method }) {
    try {
      if (method === 'POST') {
        const { bytes } = await this.bidi('network.getData', { dataType: 'request', request });
        const text = bytes.type === 'base64' ? Buffer.from(bytes.value, 'base64').toString() : bytes.value;
        this.sent.push(...JSON.parse(text).evs);
      }
      const value = { type: 'string', value: '*' };
      await this.bidi('network.provideResponse', {
        request,
        statusCode: 204,
        headers: [{ name: 'access-control-allow-origin', value }],
      });
    } catch (e) {
      this.errors.push(`the collector: ${e.message}`);
    }
  }

  bidi(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.#nextId;
      this.#waiting.set(id, { resolve, reject });
      this.#ws.send(JSON.stringify({ id, method, params }));
    });
  }

  /** `tap`: as if the player had just touched the page. */
  async evaluate(expression, tap = false) {
    let r;
    try {
      r = await this.bidi('script.evaluate', {
        expression,
        target: { context: this.ctx },
        awaitPromise: true,
        userActivation: tap,
      });
    } catch (e) {
      // the page went while it was asked: say it in the word the smoke test's `between` looks for
      throw /no such frame|realm|discarded|AbortError|actor/i.test(e.message)
        ? new Error(`context gone: ${e.message}`)
        : e;
    }
    if (r.type === 'exception') throw new Error(`in the page: ${r.exceptionDetails.text}`);
    return plain(r.result);
  }

  /** A real press on the middle of `sel`, by the mouse: the browser sees a person's gesture. */
  async tap(sel) {
    const at = await this.evaluate(
      `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' });
        const r = e.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; })()`,
    );
    if (!at) return false;
    const [x, y] = at;
    await this.bidi('input.performActions', {
      context: this.ctx,
      actions: [
        {
          type: 'pointer',
          id: 'mouse',
          actions: [
            { type: 'pointerMove', x, y },
            { type: 'pointerDown', button: 0 },
            { type: 'pause', duration: 40 },
            { type: 'pointerUp', button: 0 },
          ],
        },
      ],
    });
    return true;
  }

  /** Hold (or let go of) a key; `value` as WebDriver names it ('\uE012' the left arrow). */
  key(value, down) {
    return this.bidi('input.performActions', {
      context: this.ctx,
      actions: [{ type: 'key', id: 'keys', actions: [{ type: down ? 'keyDown' : 'keyUp', value }] }],
    });
  }

  async png(path) {
    const { data } = await this.bidi('browsingContext.captureScreenshot', { context: this.ctx });
    writeFileSync(path, Buffer.from(data, 'base64'));
  }

  /** Refuse our own files that match (the Bridge and the collector are always off). */
  block(more) {
    this.#blocked = more.map(globRe);
    return Promise.resolve();
  }

  release() {
    this.hold = null;
    for (const send of this.#held.splice(0)) send();
  }

  /** The page's size. The pointer stays a mouse's, so what `(pointer: coarse)` styles is not seen here. */
  async view({ w, h, dsf = 1 }) {
    const context = this.ctx;
    await this.bidi('browsingContext.setViewport', {
      context,
      viewport: { width: w, height: h },
      devicePixelRatio: dsf,
    });
  }

  /** A script for every new document; gives the way to take it off again. */
  async preload(source) {
    const { script } = await this.bidi('script.addPreloadScript', {
      functionDeclaration: `() => {${source}\n}`,
      contexts: [this.ctx],
    });
    return script;
  }

  /** The few debugging calls the smoke test's runs make, in BiDi. */
  async cdp(method, p = {}) {
    switch (method) {
      case 'Emulation.setDeviceMetricsOverride':
        return this.view({ w: p.width, h: p.height, dsf: p.deviceScaleFactor });
      case 'Page.captureScreenshot':
        return this.bidi('browsingContext.captureScreenshot', { context: this.ctx });
      case 'Page.addScriptToEvaluateOnNewDocument':
        return { identifier: await this.preload(p.source) };
      case 'Page.removeScriptToEvaluateOnNewDocument':
        return this.bidi('script.removePreloadScript', { script: p.identifier });
      case 'Network.setCacheDisabled':
        return this.bidi('network.setCacheBehavior', { cacheBehavior: p.cacheDisabled ? 'bypass' : 'default' });
      case 'Emulation.setFocusEmulationEnabled': // the tab has it
        return {};
      default:
        throw new Error(`no ${method} for Firefox`);
    }
  }

  /** As the smoke test's: `save` a JSON string, null for a new player, undefined for the storage as it is.
   *  For a page on its own clock: `bare`, and `go`. */
  async open(query, save, view = {}) {
    await this.view({ w: this.w, h: this.h, ...view });
    if (this.#script) await this.bidi('script.removePreloadScript', { script: this.#script });
    this.#script = await this.preload(shim(save ?? null, `run${save === undefined ? this.#runs : ++this.#runs}`));
    await this.go(`/?${query}`);
  }

  /** No script of ours in the documents from now on: the page as a player has it. */
  async bare() {
    if (this.#script) await this.bidi('script.removePreloadScript', { script: this.#script });
    this.#script = null;
  }

  go(path, origin = this.origin) {
    return this.bidi('browsingContext.navigate', {
      context: this.ctx,
      url: `${origin}${path}`,
      wait: 'interactive',
    });
  }

  forgive(from, expected) {
    const kept = this.errors.slice(from).filter((e) => !expected(e));
    const n = this.errors.length - from - kept.length;
    this.errors.splice(from, this.errors.length - from, ...kept);
    return n;
  }

  /** Close the browser this file started, and only that one. */
  async quit() {
    if (this.#ws?.readyState === 1) await Promise.race([this.bidi('browser.close').catch(() => {}), sleep(3000)]);
    this.#ws?.close();
    this.#server?.closeAllConnections();
    this.#server?.close();
    const gone = () => {
      if (!this.#pid) return this.#proc?.exitCode !== null;
      try {
        process.kill(this.#pid, 0);
        return false;
      } catch {
        return true;
      }
    };
    for (let i = 0; i < 100 && !gone(); i++) await sleep(50);
    if (!gone()) {
      const pid = this.#pid || this.#proc.pid;
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
      else process.kill(pid, 'SIGKILL');
    }
    try {
      if (this.#profile) rmSync(this.#profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    } catch {
      /* the OS will */
    }
  }
}
