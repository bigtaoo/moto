import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { el, N, said } from './dom.fake';
import { patchParts } from './patchParts';

/** What a string stands for: these tests write no HTML. */
const pages = new Map<string, () => N[]>();
vi.mock('./patch', async (actual) => ({
  ...(await actual<typeof import('./patch')>()),
  aside: (html: string) => el('t', {}, ...(pages.get(html)?.() ?? [])),
}));

class Live extends N {
  isConnected = true;
  matches = (sel: string): boolean => this.getAttribute('class') === sel.slice(1);
  cloneNode(): Live {
    const n = new Live(this.nodeName);
    for (const [k, v] of this.at) n.setAttribute(k, v);
    return n;
  }
}
/** A part: its class, and what is in it. */
const part = (cls: string, ...kids: (N | string)[]): N => {
  const n = new Live('div');
  n.setAttribute('class', cls);
  n.childNodes = el('t', {}, ...kids).childNodes;
  n.querySelector = () => null;
  return n;
};
const words = (n: N): string =>
  said(n)
    .replace(/<[^>]*>/g, ' ')
    .replace(/ +/g, ' ')
    .trim();

const frames: (() => void)[] = [];
const frame = (): void => frames.splice(0).forEach((f) => void f());
let page: Live;
const as = (): HTMLElement => page as unknown as HTMLElement;
beforeEach(() => {
  frames.length = 0;
  page = new Live('div');
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f));
  vi.stubGlobal('setTimeout', (f: () => void) => f());
  vi.stubGlobal('document', { createDocumentFragment: () => new N('f') });
});
afterEach(() => vi.unstubAllGlobals());

const list = (...ids: string[]): N => part('tiles', ...ids.map((i) => part(`t${i}`, i)));
pages.set('one', () => [part('head', 'cash'), list('a', 'b', 'c'), part('foot', 'end')]);
pages.set('two', () => [part('head', 'cash'), list('a', 'B', 'c'), part('foot', 'END')]);
pages.set('short', () => [part('head', 'cash')]);

it('puts the first part in at once and the rest a part to a frame, a list tile by tile', async () => {
  const each = vi.fn();
  const all = patchParts(as(), 'one', { lists: '.tiles', each });
  const seen = [words(page)];
  while (frames.length) {
    frame();
    seen.push(words(page));
  }
  await all;
  // the list by itself is a part too
  expect(seen).toEqual(['cash', 'cash', 'cash a', 'cash a b', 'cash a b c', 'cash a b c end']);
  expect(each).toHaveBeenCalledTimes(6);
});

it('takes `few` parts to a frame where they are small', () => {
  void patchParts(as(), 'one', { lists: '.tiles', few: 3 });
  expect(words(page)).toBe('cash a');
});

it('spends no frame on what is there already, and starts with the part that was tapped', () => {
  void patchParts(as(), 'one', { lists: '.tiles' });
  while (frames.length) frame();
  void patchParts(as(), 'two', { lists: '.tiles', first: '.foot' });
  expect(words(page)).toBe('cash a b c END');
  frame();
  expect(words(page)).toBe('cash a B c END');
});

it('is taken over by the next draw, and leaves nothing of a longer page', () => {
  void patchParts(as(), 'one', { lists: '.tiles' });
  void patchParts(as(), 'short', { lists: '.tiles' });
  while (frames.length) frame();
  expect(words(page)).toBe('cash');
});

it('stops when the page is closed', () => {
  void patchParts(as(), 'one', { lists: '.tiles' });
  page.isConnected = false;
  while (frames.length) frame();
  expect(words(page)).toBe('cash');
});
