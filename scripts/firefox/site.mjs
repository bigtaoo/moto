// The built game served from a local port, for the browsers Chrome's own `Browser` cannot be (./browser.mjs here,
// ../webkit/browser.mjs): what the server saw asked for, and the ways it can be made to answer badly. Split out of
// ./browser.mjs in §3.3.265; the names are scripts/smoke/browser.mjs's.

import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { TYPES } from '../smoke/browser.mjs';

const globRe = (g) => new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);

export class Site {
  /** The addresses refused because `block` said to. */
  refused = [];
  asked = [];
  delay = 0;
  hold = null;
  /** Nothing is to be kept: for a browser with no switch of its own for that. */
  noStore = false;
  /** How our server refuses what `block` names: the connection dropped, or a status (503). */
  how = 'drop';
  /** A style sheet as the page is to have it, from what is on the disk (null: as it is). */
  restyle = null;
  origin = '';
  #held = [];
  /** The answers kept from pages that stand still (`standing`), and who waits for one to begin. */
  #still = [];
  #stands = null;
  #awake = false;
  #blocked = [];
  #server = null;

  constructor(dir) {
    this.dir = dir;
  }

  async serve() {
    const dir = this.dir;
    this.#server = createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
      if (rel === 'favicon.ico') return void res.writeHead(204).end();
      if (rel === 'blank' || rel === 'host')
        return void res
          .writeHead(200, { 'content-type': 'text/html' })
          .end(rel === 'host' ? this.#host() : '<!doctype html>');
      if (rel === 'held') {
        if (this.#awake) return void res.writeHead(204).end();
        this.#still.push(res);
        return void this.#stands?.();
      }
      const path = join(dir, rel);
      if (!path.startsWith(dir) || !existsSync(path)) return void res.writeHead(404).end();
      const send = () => {
        const keep = this.noStore ? { 'cache-control': 'no-store' } : {};
        res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream', ...keep });
        createReadStream(path).pipe(res);
      };
      if (this.restyle && extname(path) === '.css')
        return void res.writeHead(200, { 'content-type': TYPES['.css'] }).end(this.restyle(readFileSync(path, 'utf8')));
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

  /** Refuse our own files that match (the Bridge and the collector are always off). */
  block(more) {
    this.#blocked = more.map(globRe);
    return Promise.resolve();
  }

  release() {
    this.hold = null;
    for (const send of this.#held.splice(0)) send();
  }

  /** Until a page asks for `/held`, which is not answered before `thaw`: asked for without a promise, it holds the
   *  page's thread. */
  standing() {
    this.#awake = false;
    return new Promise((r) => {
      this.#stands = r;
    });
  }
  thaw() {
    this.#awake = true;
    for (const res of this.#still.splice(0)) res.writeHead(204).end();
  }

  shut() {
    this.#server?.closeAllConnections();
    this.#server?.close();
  }
}
