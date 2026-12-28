// §3.3.265: scripts/twoTabs.mjs in WebKit (`--webkit`): tabs of one browser on one storage, answering to the names of
// scripts/upgrade/tab.mjs. Two things there is no call for here have a stand-in: a frozen tab is one kept waiting in a
// request that is not answered, and a crash is the one Playwright's own tests make.

import { Tab, sideBySide } from '../upgrade/tab.mjs';
import { WebKit, listen } from './browser.mjs';

/** A socket's outside: the pages here are not driven over one. */
const NO_SOCKET = { readyState: WebSocket.OPEN, close() {}, addEventListener() {} };

class WebKitTab extends Tab {
  #scripts = new Map();

  constructor(b, page) {
    super({ ...NO_SOCKET }, b.origin);
    this.b = b;
    this.page = page;
    listen(page, (url) => url.startsWith(b.origin) && !url.endsWith('/held'), this);
    page.on('crash', () => this.errors.push('the tab crashed'));
  }

  evaluate(expression) {
    return this.page.evaluate(expression);
  }

  async cdp(method, p = {}) {
    switch (method) {
      case 'Page.addScriptToEvaluateOnNewDocument': {
        const identifier = String(this.#scripts.size + 1);
        this.#scripts.set(identifier, await this.page.addInitScript({ content: p.source }));
        return { identifier };
      }
      case 'Page.removeScriptToEvaluateOnNewDocument':
        return this.#scripts.get(p.identifier).dispose();
      case 'Page.navigate':
        return this.page.goto(p.url, { waitUntil: 'commit' });
      case 'Page.setWebLifecycleState':
        return p.state === 'frozen' ? this.#freeze() : this.b.thaw();
      case 'Page.crash': {
        const impl = this.page._connection.toImpl(this.page);
        return (impl.delegate ?? impl._delegate)._session.send('Page.crash', {});
      }
      default:
        throw new Error(`no ${method} for WebKit`);
    }
  }

  /** The page's one thread stands in a request until `thaw`: no timer, no message, no lock given up, as when frozen.
   *  The engine gives a request up after ten seconds, so it is asked for again, without the page getting a turn. */
  async #freeze() {
    const stands = this.b.standing();
    await this.evaluate(
      `void setTimeout(() => { for (;;) try { const x = new XMLHttpRequest(); x.open('GET', '/held', false); return x.send(); } catch {} }, 0)`,
    );
    await stands;
  }

  async holdBack(part) {
    this.b.hold = new RegExp(part);
  }
  async free() {
    this.b.release();
  }
  close() {
    return this.page.close();
  }
}

/** Start the browser over both builds, as scripts/upgrade/tab.mjs does. */
export async function both(oldDist, newDist) {
  const site = sideBySide(oldDist, newDist);
  const b = new WebKit(site.dir, 960, 540);
  const quit = async () => {
    await b.quit();
    site.drop();
  };
  try {
    await b.start();
  } catch (e) {
    await quit();
    throw e;
  }
  return { b, tab: async () => new WebKitTab(b, await b.page.context().newPage()), quit };
}
