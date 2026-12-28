// §3.3.265: the engine Safari is made with, for the checks that were only ever run in Chrome and Firefox. It is
// Playwright's build of WebKit (./find.mjs), not Safari: no sound at all in the Windows one, no phone's lifecycle, no
// real notch. It answers to the same names as scripts/smoke/browser.mjs, so the smoke test's runs and Firefox's own
// (scripts/firefox/own.mjs) go through it as they are.

import { writeFileSync } from 'node:fs';
import { Site } from '../firefox/site.mjs';
import { sleep } from '../smoke/browser.mjs';
import { shim } from '../smoke/shim.mjs';
import { HOW, find } from './find.mjs';

/** Off the network, as in the smoke test: the Bridge refused, the collector answered here with what the real one says. */
const BRIDGE = /^https?:\/\/bridge\.playgama\.com\//;
const COLLECTOR = /^https?:\/\/dx\.gamestao\.com\//;

/** Firefox's runs press keys by WebDriver's names for them. */
const KEYS = { '\uE012': 'ArrowLeft', '\uE014': 'ArrowRight', ' ': 'Space' };

/** What Safari does to a page whose cookies are all blocked: storage throws when it is so much as looked at. This build
 *  has no such setting, so the page is given the throw. */
const DENIED = `for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { configurable: true,
  get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } });`;

/** A page's console and its throws, into `errors` and `warnings`, in the words the smoke test's runs know. `ours` says
 *  whose failed loads count: a refused Bridge is no fault of the game's. */
export function listen(page, ours, { errors, warnings = [], other = [] }) {
  page.on('pageerror', (e) => errors.push(`uncaught: ${e.name}: ${e.message}`));
  page.on('console', (m) => {
    const { url } = m.location();
    if (m.type() === 'warning') return void warnings.push(m.text());
    if (m.type() !== 'error' || url.endsWith('/favicon.ico')) return;
    if (!/^(Failed to load resource|WebSocket connection)/.test(m.text())) errors.push(`console.error: ${m.text()}`);
    else (ours(url) || !url ? errors : other).push(`log: ${m.text()} (${url})`);
  });
}

export class WebKit extends Site {
  /** As in the smoke test's Browser. */
  errors = [];
  /** Every console warning: read by a person, not judged. */
  warnings = [];
  /** A chunk whose own import failed is never asked for again in the same page (scripts/smoke/checks.mjs `startedOver`). */
  keeps = true;
  /** What the game sent its collector, event by event. */
  sent = [];
  /** Pictures are wanted. This build stops putting a WebGL canvas into its screenshots once the canvas has changed size
   *  (it goes on drawing: the lit-canvas checks read it), so the game's quality, which sizes it, is held still. */
  still = false;
  version = '';
  page = null;
  ctx = null;
  #browser = null;
  #script = null;
  #scripts = new Map();
  #ids = 0;
  #runs = 0;

  /** `phone`: a touch screen's page, whose pointer is coarse. `denied`: a browser that lets pages keep nothing. */
  constructor(dir, w, h, { phone = false, denied = false } = {}) {
    super(dir);
    this.w = w;
    this.h = h;
    this.phone = phone;
    this.denied = denied;
  }

  async start() {
    const pw = find();
    if (!pw) throw new Error(HOW);
    await this.serve();
    this.#browser = await pw.webkit.launch();
    this.version = this.#browser.version();
    await this.#fresh();
    if (this.denied) await this.preload(DENIED);
  }

  /** A page in a process of its own, with the storage and the scripts of the one before it. */
  async #fresh() {
    const old = this.page?.context();
    const context = await this.#browser.newContext({
      storageState: await old?.storageState(),
      viewport: { width: this.w, height: this.h },
      isMobile: this.phone,
      hasTouch: this.phone,
    });
    await context.route(BRIDGE, (r) => {
      this.refused.push(r.request().url());
      return r.abort();
    });
    await context.route(COLLECTOR, (r) => this.#collect(r));
    this.page = await context.newPage();
    this.ctx = this.page.mainFrame();
    listen(this.page, (url) => url.startsWith(this.origin) || url.startsWith(this.portal), this);
    for (const s of this.#scripts.values()) s.on = await this.page.addInitScript({ content: s.source });
    await old?.close();
  }

  /** A batch for the collector: read, and answered as the server does. */
  async #collect(r) {
    try {
      // the last batch, a `sendBeacon` as the page goes, is shown here without what is in it
      const body = r.request().method() === 'POST' && r.request().postData();
      if (body) this.sent.push(...JSON.parse(body).evs);
      await r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    } catch (e) {
      this.errors.push(`the collector: ${e.message}`);
    }
  }

  /** To the portal's page: every call after this one is to the frame in it. */
  async toHost() {
    this.ctx = this.page.mainFrame();
    await this.go('/host', this.portal);
    for (let i = 0; i < 200; i++, await sleep(25)) {
      const [frame] = this.page.mainFrame().childFrames();
      if (frame?.url().startsWith(this.origin)) return void (this.ctx = frame);
    }
    throw new Error("the portal's frame never came");
  }

  async evaluate(expression) {
    try {
      return await this.ctx.evaluate(expression);
    } catch (e) {
      throw /context|navigat|detached|closed/i.test(e.message)
        ? new Error(`context gone: ${e.message}`)
        : new Error(`in the page: ${e.message}`);
    }
  }

  /** A real press on the middle of `sel`, by the mouse or, on a phone, a finger: the browser sees a person's gesture.
   *  Not before it has stood still for a moment: a card still taking its lines in moves its buttons from under a press. */
  async tap(sel) {
    const where = `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' });
        const r = e.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; })()`;
    let at = await this.evaluate(where);
    for (let i = 0, still = 0; at && still < 6 && i < 200; i++) {
      await sleep(25);
      const now = await this.evaluate(where);
      still = String(now) === String(at) ? still + 1 : 0;
      at = now;
    }
    if (!at) return false;
    const frame = this.ctx.parentFrame() ? await (await this.ctx.frameElement()).boundingBox() : { x: 0, y: 0 };
    const [x, y] = [at[0] + frame.x, at[1] + frame.y];
    if (this.phone) await this.page.touchscreen.tap(x, y);
    else await this.page.mouse.click(x, y, { delay: 40 });
    return true;
  }

  key(value, down) {
    const k = KEYS[value] ?? value;
    return down ? this.page.keyboard.down(k) : this.page.keyboard.up(k);
  }

  async png(path) {
    writeFileSync(path, await this.page.screenshot());
  }

  /** The page's size. What makes it a phone's is set when the browser is made. */
  view({ w, h }) {
    return this.page.setViewportSize({ width: w, height: h });
  }

  /** A script for every new document; gives the way to take it off again. */
  async preload(source) {
    const id = String(++this.#ids);
    this.#scripts.set(id, { source, on: await this.page.addInitScript({ content: source }) });
    return id;
  }
  async #unload(id) {
    await this.#scripts.get(id).on.dispose();
    this.#scripts.delete(id);
  }

  /** The few debugging calls the smoke test's runs make. */
  async cdp(method, p = {}) {
    switch (method) {
      case 'Emulation.setDeviceMetricsOverride':
        return this.view({ w: p.width, h: p.height });
      case 'Page.captureScreenshot':
        return { data: (await this.page.screenshot()).toString('base64') };
      case 'Page.addScriptToEvaluateOnNewDocument':
        return { identifier: await this.preload(p.source) };
      case 'Page.removeScriptToEvaluateOnNewDocument':
        return this.#unload(p.identifier);
      // no switch for it here: our server says so, and what a process keeps in its memory all the same (files, and the
      // failures of them: src/startOver.ts) goes with the process
      case 'Network.setCacheDisabled':
        this.noStore = p.cacheDisabled;
        if (this.noStore) await this.#fresh();
        return {};
      case 'Emulation.setFocusEmulationEnabled': // the page has it
        return {};
      default:
        throw new Error(`no ${method} for WebKit`);
    }
  }

  /** As the smoke test's: `save` a JSON string, null for a new player, undefined for the storage as it is.
   *  For a page on its own clock: `bare`, and `go`. */
  async open(query, save, view = {}) {
    await this.view({ w: this.w, h: this.h, ...view });
    await this.bare();
    this.#script = await this.preload(shim(save ?? null, `run${save === undefined ? this.#runs : ++this.#runs}`));
    await this.go(`/?${query}`);
  }

  /** No script of ours in the documents from now on: the page as a player has it. */
  async bare() {
    if (this.#script) await this.#unload(this.#script);
    this.#script = null;
  }

  async go(path, origin = this.origin) {
    const still = this.still && path.includes('?') && !path.includes('quality=') ? '&quality=2' : '';
    await this.ctx.goto(`${origin}${path}${still}`, { waitUntil: 'domcontentloaded' });
  }

  forgive(from, expected) {
    const kept = this.errors.slice(from).filter((e) => !expected(e));
    const n = this.errors.length - from - kept.length;
    this.errors.splice(from, this.errors.length - from, ...kept);
    return n;
  }

  async quit() {
    await this.#browser?.close();
    this.shut();
  }
}
