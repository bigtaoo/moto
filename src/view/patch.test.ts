// §3.3.218: a page is changed, not made again. There is no DOM in these tests: a few lines of one stand in.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepFocus, match } from './patch';

class N {
  childNodes: N[] = [];
  nodeValue: string | null = null;
  at = new Map<string, string>();
  constructor(
    readonly nodeName: string,
    readonly nodeType = 1,
  ) {}
  get attributes(): { name: string; value: string }[] {
    return [...this.at].map(([name, value]) => ({ name, value }));
  }
  getAttribute = (k: string): string | null => this.at.get(k) ?? null;
  hasAttribute = (k: string): boolean => this.at.has(k);
  setAttribute = (k: string, v: string): void => void this.at.set(k, v);
  removeAttribute = (k: string): void => void this.at.delete(k);
  isEqualNode = (n: N): boolean => said(this) === said(n);
  querySelector = (): N | null => find(this);
  appendChild = (n: N): void => void this.childNodes.push(n);
  removeChild = (n: N): void => void this.childNodes.splice(this.childNodes.indexOf(n), 1);
  replaceChild = (n: N, old: N): void => void this.childNodes.splice(this.childNodes.indexOf(old), 1, n);
}
const text = (s: string): N => Object.assign(new N('#text', 3), { nodeValue: s });
const el = (name: string, at: Record<string, string>, ...kids: (N | string)[]): N => {
  const n = new N(name);
  for (const [k, v] of Object.entries(at)) n.setAttribute(k, v);
  n.childNodes = kids.map((k) => (typeof k === 'string' ? text(k) : k));
  return n;
};
/** The one question the module asks: a `fresh` or `just` anywhere below. */
const find = (n: N): N | null =>
  n.childNodes.reduce<N | null>(
    (got, k) => got ?? (/\b(fresh|just)\b/.test(k.at.get('class') ?? '') ? k : find(k)),
    null,
  );
const said = (n: N): string =>
  n.nodeType === 3
    ? (n.nodeValue as string)
    : `<${[n.nodeName, ...n.attributes.map((a) => `${a.name}=${a.value}`).sort()].join(' ')}>${n.childNodes.map(said).join('')}</>`;
const run = (live: N, next: N): void => match(live as unknown as Node, next as unknown as Node);

const tile = (id: string, on: boolean, n: string): N =>
  el('button', { 'data-id': id, ...(on ? { class: 'on' } : {}) }, el('img', { src: `data:${id}` }), el('b', {}, n));

describe('a page drawn again', () => {
  it('ends up as it would have been made', () => {
    const next = (): N => el('div', {}, tile('a', false, '1'), el('p', {}, 'new'), 'loose', tile('b', true, '3'));
    for (const live of [
      el('div', {}),
      el('div', {}, tile('a', true, '1'), tile('b', false, '2')),
      el('div', {}, 'x', 'y', 'z', 'w', 'more', tile('c', false, '9')),
    ]) {
      run(live, next());
      expect(said(live)).toBe(said(next()));
    }
  });

  it('keeps the nodes that are there, the picture among them, and changes what differs', () => {
    const live = el('div', {}, tile('a', true, '1'), tile('b', false, '2'));
    const [a, b] = live.childNodes;
    const pictures = [a.childNodes[0], b.childNodes[0]];
    run(live, el('div', {}, tile('a', false, '1'), tile('b', true, '3')));
    expect(live.childNodes).toEqual([a, b]);
    expect(live.childNodes[0]).toBe(a);
    expect([a.childNodes[0], b.childNodes[0]].every((p, i) => p === pictures[i])).toBe(true);
    expect([a.getAttribute('class'), b.getAttribute('class')]).toEqual([null, 'on']);
    expect(said(b)).toContain('3');
  });

  it('puts in new what plays as it comes', () => {
    const star = (): N => el('i', { class: 'on fresh' });
    const live = el('div', {}, star());
    const was = live.childNodes[0];
    run(live, el('div', {}, star()));
    expect(live.childNodes[0]).not.toBe(was);
    run(live, el('div', {}, el('i', { class: 'on refreshed' })));
    const kept = live.childNodes[0];
    run(live, el('div', {}, el('i', { class: 'on refreshed' })));
    expect(live.childNodes[0]).toBe(kept);
  });

  it('leaves the picture in a place that asks for the same one', () => {
    const place = (art: string, ...kids: N[]): N => el('span', { 'data-art': art }, ...kids);
    const live = el('div', {}, place('r3', el('img', { src: 'x' })), place('wpan', el('img', { src: 'y' })));
    run(live, el('div', {}, place('r3'), place('wbat')));
    expect(live.childNodes.map((n) => n.childNodes.length)).toEqual([1, 0]);
  });
});

describe('the keyboard', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('stays where it is, and goes to the first that can be pressed when its button is gone or dead', () => {
    const on: string[] = [];
    const page = {
      contains: () => true,
      querySelector: (s: string) => (s.startsWith('.buy') ? null : { focus: () => on.push(s) }),
    } as unknown as HTMLElement;
    vi.stubGlobal('document', { activeElement: { disabled: false } });
    keepFocus(page, '.back');
    expect(on).toEqual([]);
    vi.stubGlobal('document', { activeElement: { disabled: true } });
    keepFocus(page, '.buy', '.back');
    expect(on).toEqual(['.back:not(:disabled)']);
  });
});
