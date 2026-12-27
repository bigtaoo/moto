// §3.3.257: one browser, two builds, any number of tabs. The builds stand side by side under one origin
// (`/old/`, `/new/`), so they share their storage exactly as two versions of the game on the portal do.

import { mkdtempSync, rmdirSync, symlinkSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Browser, OFFLINE } from '../smoke/browser.mjs';
import { Checks, SHOWN } from '../smoke/checks.mjs';
import { PG, page } from './page.mjs';

export const OLD = 'old';
export const NEW = 'new';

/** The two built games under one folder, through links: `drop` takes the links away, never what they lead to. */
export function sideBySide(oldDist, newDist) {
  const dir = mkdtempSync(join(tmpdir(), 'upgrade-'));
  const links = Object.entries({ [OLD]: oldDist, [NEW]: newDist }).filter(([, at]) => at);
  for (const [name, at] of links) symlinkSync(resolve(at), join(dir, name), 'junction');
  return {
    dir,
    drop() {
      for (const [name] of links) unlinkSync(join(dir, name));
      rmdirSync(dir);
    },
  };
}

/** A page of the browser's, driven over its own debugging socket. `Checks` can drive it (evaluate, cdp, errors). */
export class Tab {
  /** Uncaught throws, console errors and our own origin's failed loads. */
  errors = [];
  /** What the browser's log says of other origins: a refused cross-origin request ends up here. */
  other = [];
  #nextId = 0;
  #waiting = new Map();
  #script = null;

  constructor(ws, origin) {
    this.ws = ws;
    this.origin = origin;
    ws.onmessage = (e) => this.#message(JSON.parse(e.data));
    // a tab that is gone answers nothing more: whoever still waits must hear so, not wait for good
    ws.onclose = () => {
      for (const w of this.#waiting.values()) w.bad(new Error('the tab is closed'));
      this.#waiting.clear();
    };
    this.c = new Checks(this, false);
  }

  /** A new tab in `b`'s window. */
  static async open(b) {
    const { targetId } = await b.cdp('Target.createTarget', { url: 'about:blank' });
    const ws = new WebSocket(b.ws.url.replace(/[^/]+$/, targetId));
    await new Promise((ok, bad) => {
      ws.onopen = ok;
      ws.onerror = () => bad(new Error('the tab would not open'));
    });
    const tab = new Tab(ws, b.origin);
    for (const d of ['Page', 'Runtime', 'Log', 'Network']) await tab.cdp(`${d}.enable`);
    // the countdown waits for a page that has the focus, and only one of two tabs would
    await tab.cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
    await tab.cdp('Network.setBlockedURLs', { urls: OFFLINE });
    await tab.cdp('Emulation.setDeviceMetricsOverride', {
      width: 960,
      height: 540,
      deviceScaleFactor: 1,
      mobile: false,
    });
    return tab;
  }

  #message(m) {
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      this.errors.push(`uncaught: ${d.exception?.description ?? d.text}`);
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      this.errors.push(`console.error: ${m.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ')}`);
    } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
      const { text, url = '' } = m.params.entry;
      if (url.endsWith('/favicon.ico')) return; // Chrome asks for it by itself; the game has none
      (url.startsWith(this.origin) ? this.errors : this.other).push(`log: ${text} (${url})`);
    }
    const w = this.#waiting.get(m.id);
    if (!w) return;
    this.#waiting.delete(m.id);
    m.error ? w.bad(new Error(m.error.message)) : w.ok(m.result);
  }

  cdp(method, params = {}) {
    return new Promise((ok, bad) => {
      if (this.ws.readyState !== WebSocket.OPEN) return bad(new Error('the tab is closed'));
      const id = ++this.#nextId;
      this.#waiting.set(id, { ok, bad });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const r = await this.cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails)
      throw new Error(`in the page: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  }

  /** Load `build` at `query`; `how` is page.mjs's options. The storage is as the last visit left it. */
  async open(build, query, how = {}) {
    if (this.#script) await this.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: this.#script });
    const { identifier } = await this.cdp('Page.addScriptToEvaluateOnNewDocument', { source: page(how) });
    this.#script = identifier;
    // leave the last page first: `until` must not read the old document's answer as the new one's
    await this.blank();
    await this.cdp('Page.navigate', { url: `${this.origin}/${build}/index.html?${query}` });
  }

  /** A document of our origin's with no game in it, to read and write the storage from. */
  async blank() {
    await this.cdp('Page.navigate', { url: `${this.origin}/${NEW}/playgama-bridge-config.json` });
    for (let i = 0; i < 200; i++) {
      const at = await this.evaluate('location.pathname + document.readyState').catch(() => '');
      if (at.endsWith('.jsoncomplete')) return;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error('the empty page never came');
  }

  /** Hold back every request whose address has `part` in it, until `free`. */
  async holdBack(part) {
    await this.cdp('Fetch.enable', { patterns: [{ urlPattern: `*${part}*` }] });
  }
  async free() {
    await this.cdp('Fetch.disable');
  }

  /** Closed, as the player closes it. The socket often goes before the answer to `Page.close`: that is closed too. */
  async close() {
    const gone = new Promise((ok) => this.ws.addEventListener('close', ok));
    await Promise.race([gone, this.cdp('Page.close')]).catch(() => {});
  }

  /** Everything the origin keeps, by key. */
  store() {
    return this.evaluate('Object.fromEntries(Object.entries(localStorage))');
  }

  /** Put the origin's storage as it was, and nothing else in it. */
  async restore(all) {
    await this.blank();
    await this.evaluate(
      `(() => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(all)})) localStorage.setItem(k, v); })()`,
    );
  }

  /** The save as it stands in `slot` ('' the main one, '_bak', '_broken'), or null. */
  async save(slot = '', bridge = true) {
    const key = bridge ? `${PG}save${slot}` : `dummy-brawl-v1${slot.replace('_', '-')}`;
    return JSON.parse((await this.evaluate(`localStorage.getItem(${JSON.stringify(key)})`)) ?? 'null');
  }

  beats(n) {
    return this.c.beats(n);
  }

  /** The title card, with or without a bot's `__game` to ask. */
  title() {
    return this.c.until(
      `${SHOWN('#title')} && !document.querySelector('.launch') && !!document.querySelector('#titleinfo button')`,
      { tries: 400 },
    );
  }

  /** Step the race that is on to its results. */
  results() {
    return this.c.until(SHOWN('#results'), { n: 120, tries: 600, real: 2 });
  }
}

/** Start the browser over both builds. */
export async function both(oldDist, newDist) {
  const site = sideBySide(oldDist, newDist);
  const b = new Browser(site.dir, 960, 540);
  try {
    await b.start();
  } catch (e) {
    await b.quit();
    site.drop();
    throw e;
  }
  const tabs = [];
  return {
    b,
    async tab() {
      const tab = await Tab.open(b);
      tabs.push(tab);
      return tab;
    },
    async quit() {
      for (const t of tabs) t.ws.close();
      await b.quit();
      site.drop();
    },
  };
}
