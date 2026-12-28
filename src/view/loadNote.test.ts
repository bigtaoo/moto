// §3.3.265: WebKit never asks again for a chunk whose own import was refused, so "try again" alone left the player
// outside for good. The second time in vain, with the server there, the note's button reloads the page.
import { beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ trouble: null as string | null, screen: 'title', stuck: false, log: [] as string[] }));
vi.mock('../saveStore', () => ({
  store: {
    get trouble() {
      return h.trouble;
    },
    settled: async () => void h.log.push('settled'),
  },
}));
vi.mock('../raceEnd', () => ({ paidUp: async () => void h.log.push('paid') }));
vi.mock('../funnel', () => ({ currentScreen: () => h.screen }));
vi.mock('../lazy', () => ({ stuck: () => h.stuck }));

class El {
  className = '';
  onclick = () => {};
  kids: El[] = [];
  text = '';
  on = new Set<string>();
  classList = {
    add: (c: string) => this.on.add(c),
    remove: (c: string) => this.on.delete(c),
    contains: (c: string) => this.on.has(c),
  };
  parent: El | null = null;
  set textContent(s: string) {
    this.text = s;
    this.kids = [];
  }
  setAttribute() {}
  appendChild(e: El) {
    e.parent = this;
    this.kids.push(e);
  }
  remove() {
    if (this.parent) this.parent.kids = this.parent.kids.filter((k) => k !== this);
  }
  querySelector() {
    return this.kids[0] ?? null;
  }
}
let body: El;
let room = false;
let server: (url: string, how?: RequestInit) => Promise<{ ok: boolean; arrayBuffer?: () => Promise<unknown> }>;
let failed: (e: { target: unknown }) => void;
let loadNote: typeof import('./loadNote').loadNote;
const buttons = () => body.kids[0].kids.map((k) => k.text);
const shown = () => body.kids[0].on.has('on');
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  Object.assign(h, { trouble: null, screen: 'title', stuck: false, log: [] });
  body = new El();
  room = false;
  server = async () => ({ ok: true });
  vi.stubGlobal('document', { body, createElement: () => new El(), querySelector: () => (room ? {} : null) });
  vi.stubGlobal('location', { pathname: '/', reload: () => h.log.push('reload') });
  vi.stubGlobal('fetch', (url: string, how?: RequestInit) => server(url, how));
  vi.stubGlobal('addEventListener', (type: string, f: typeof failed, first: boolean) => {
    if (type === 'error' && first) failed = f;
  });
  ({ loadNote } = await import('./loadNote'));
});

it('the second time in vain it offers a reload, once the save is down', async () => {
  loadNote(undefined, undefined, 'menu');
  await settle();
  expect(buttons()).toEqual([]);
  loadNote(undefined, undefined, 'book'); // another one's first time
  await settle();
  expect(buttons()).toEqual([]);
  loadNote(undefined, undefined, 'menu');
  await settle();
  expect(buttons()).toEqual(['Reload']);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(shown()).toBe(true); // it waits to be used
  body.kids[0].kids[0].onclick();
  await settle();
  expect(h.log).toEqual(['paid', 'settled', 'reload']);
});

it('in place of "try again", not next to it', async () => {
  const again = vi.fn();
  loadNote(again, undefined, 'lab');
  await settle();
  expect(buttons()).toEqual(['Try again']);
  loadNote(again, undefined, 'lab');
  await settle();
  expect(buttons()).toEqual(['Reload']);
});

it.each<[string, () => void]>([
  ['the network is down', () => (server = () => Promise.reject(new Error('offline')))],
  ['our server is', () => (server = async () => ({ ok: false }))],
  ['the save is not being kept', () => (h.trouble = 'save')],
  ['a race is on', () => (h.screen = 'race')],
  ['others wait in a room', () => (room = true)],
  ['a request hangs, which the next tap lets go of', () => (h.stuck = true)],
])('no reload while %s', async (_, so) => {
  so();
  const again = vi.fn();
  for (let i = 0; i < 3; i++) loadNote(again, undefined, 'lab');
  await settle();
  expect(buttons()).toEqual(['Try again']);
});

it('an answer that comes late does not touch the next note', async () => {
  loadNote(undefined, undefined, 'menu');
  let answer = (_: { ok: boolean }) => {};
  server = () => new Promise((ok) => (answer = ok));
  loadNote(undefined, undefined, 'menu');
  loadNote(undefined, undefined, 'book');
  answer({ ok: true });
  await settle();
  expect(buttons()).toEqual([]);
});

/** Twice in vain, then the reload is pressed. */
const pressReload = async () => {
  loadNote(undefined, undefined, 'menu');
  loadNote(undefined, undefined, 'menu');
  await settle();
  body.kids[0].kids[0].onclick();
  await settle();
};

it('what a preload was refused is fetched before the reload, or WebKit hands the kept failure to the new page', async () => {
  let come = () => {};
  server = async (url, how) => {
    if (url === '/') return { ok: true };
    h.log.push(`${url} ${how?.cache}`);
    return { ok: true, arrayBuffer: () => new Promise<void>((ok) => (come = ok)) };
  };
  failed({ target: { rel: 'modulepreload', href: 'a.js' } });
  failed({ target: { rel: 'modulepreload', href: 'a.js' } });
  failed({ target: { rel: 'stylesheet', href: 'a.css' } });
  failed({ target: null });
  await pressReload();
  expect(h.log).toEqual(['a.js reload', 'paid', 'settled']);
  come();
  await settle();
  expect(h.log).toEqual(['a.js reload', 'paid', 'settled', 'reload']);
});

it.each<[string, () => Promise<{ ok: boolean }>]>([
  ['fails', () => Promise.reject(new Error('offline'))],
  ['never answers', () => new Promise(() => {})],
])('a fetch that %s does not hold the reload up for long', async (_, answer) => {
  server = async (url) => (url === '/' ? { ok: true } : answer());
  failed({ target: { rel: 'modulepreload', href: 'a.js' } });
  await pressReload();
  await vi.advanceTimersByTimeAsync(2000);
  expect(h.log).toEqual(['paid', 'settled', 'reload']);
});
