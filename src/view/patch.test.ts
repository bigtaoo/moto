// §3.3.218: a page is changed, not made again.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { yields } from './drawn';
import { el, type N, said } from './dom.fake';
import { keepFocus, match, taps } from './patch';

const run = (live: N, next: N): boolean => match(live as unknown as Node, next as unknown as Node);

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
      querySelector: (s: string) => (s.startsWith('.buy') ? null : { focus: () => on.push(s), isConnected: true }),
    } as unknown as HTMLElement;
    vi.stubGlobal('document', { activeElement: { disabled: false } });
    keepFocus(page, '.back');
    expect(on).toEqual([]);
    vi.stubGlobal('document', { activeElement: { disabled: true } });
    keepFocus(page, '.buy', '.back');
    expect(on).toEqual([]);
    yields(); // in the next frame, before it is drawn
    expect(on).toEqual(['.back:not(:disabled)']);
  });
});

describe('a tap', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('is answered in a task of its own, unless its button is gone or dead by then', () => {
    const tasks: (() => void)[] = [];
    vi.stubGlobal('setTimeout', (f: () => void) => tasks.push(f));
    let press = (_: object): void => {};
    const page = { addEventListener: (_: string, f: typeof press) => (press = f), contains: () => true };
    const did = vi.fn();
    taps(page as unknown as HTMLElement, { buy: did });
    const b = { matches: (s: string) => s === 'buy', isConnected: true, disabled: false };
    const tap = (): void => press({ target: { closest: () => b } });
    tap();
    expect(did).not.toHaveBeenCalled();
    tasks.shift()?.();
    expect(did).toHaveBeenCalledTimes(1);
    for (const now of [{ isConnected: false }, { disabled: true }]) {
      tap();
      Object.assign(b, { isConnected: true, disabled: false }, now);
      tasks.shift()?.();
    }
    expect(did).toHaveBeenCalledTimes(1);
  });
});
