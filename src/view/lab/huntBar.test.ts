// G21: the bar over the road, on a HUD of stand-in elements: what it reads from the world, and when it goes.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { World } from '../../sim/world';

vi.doMock('../../style.huntbar.css', () => ({}));
const h = vi.hoisted(() => ({ cues: 0 }));
vi.mock('../../cues', () => ({ cue: () => h.cues++ }));
const { huntBar, clock } = await import('./huntBar');

class Node {
  className = '';
  textContent = '';
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  offsetWidth = 1;
  children: Node[] = [];
  parent: Node | null = null;
  names = new Set<string>();
  classList = {
    add: (c: string) => this.names.add(c),
    remove: (c: string) => this.names.delete(c),
    contains: (c: string) => this.names.has(c),
  };
  set innerHTML(s: string) {
    this.children = [...s.matchAll(/<(i|b|em|span)[ >]/g)].map(() => new Node());
  }
  append(n: Node): void {
    n.parent = this;
    this.children.push(n);
  }
  prepend = this.append;
  after(n: Node): void {
    this.parent?.append(n);
  }
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
  }
  querySelector(s: string): Node | null {
    if (s === '#hud') return this.children[0] ?? null;
    const last = s.slice(s.lastIndexOf('.') + 1);
    const deep = (n: Node): Node[] => n.children.flatMap((k) => [k, ...deep(k)]);
    return deep(this).find((k) => k.className === last) ?? null;
  }
}

let frames: (() => void)[];
let [app, hud, top] = [new Node(), new Node(), new Node()];
const step = (): void => {
  for (const f of frames.splice(0)) f();
};
const make = (o: object) => o as unknown as World;

beforeEach(() => {
  frames = [];
  h.cues = 0;
  [app, hud, top] = [new Node(), new Node(), new Node()];
  top.className = 'top';
  hud.append(top);
  const hp = new Node();
  hp.className = 'hp';
  top.append(hp);
  app.append(hud);
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f));
  vi.stubGlobal('document', { createElement: () => new Node() });
});
afterEach(() => vi.unstubAllGlobals());

it('counts the ninety seconds down, to the last part of a second', () => {
  expect(['-3', 0, 0.01, 30, 89.9, 90, 95].map((t) => clock(+t))).toEqual([
    '1:30',
    '1:30',
    '1:30',
    '1:00',
    '0:01',
    '0:00',
    '0:00',
  ]);
});

it('stands full before the first event, then follows the world', () => {
  const b = huntBar(app as unknown as HTMLElement, 'Bumper', 4000);
  const bar = hud.querySelector('.top .hubar');
  const [left, name, plus, sum] = bar?.children ?? [];
  expect(hud.names.has('hunting')).toBe(true);
  expect(name.textContent).toBe('Bumper');
  expect(top.querySelector('.hutime')?.textContent).toBe('1:30');
  step();
  app.names.add('racing');
  b.watch(make({ time: 1, hunt: { left: 3000, score: 1000, bars: 0 } }));
  step();
  expect([left.style.transform, plus.textContent, sum.textContent]).toEqual(['scaleX(0.750)', '+1,000', '1,000']);
  b.watch(make({ time: 3, hunt: { left: 3000, score: 1000, bars: 0 } }));
  step();
  expect(plus.textContent).toBe('');
  b.watch(make({ time: 82, hunt: { left: 3900, score: 4100, bars: 1 } }));
  step();
  expect([bar?.dataset.bars, h.cues, bar?.names.has('gone')]).toEqual(['1', 1, true]);
  expect(top.querySelector('.hutime')?.names.has('late')).toBe(true);
});

it('goes when the race is left, when it is told to, and leaves a second one standing', () => {
  huntBar(app as unknown as HTMLElement, 'Bumper', 4000);
  app.names.add('racing');
  step();
  app.names.delete('racing');
  step();
  expect(hud.querySelector('.top .hubar')).toBe(null);
  expect([top.children.length, hud.names.has('hunting'), frames.length]).toEqual([1, false, 0]);

  const one = huntBar(app as unknown as HTMLElement, 'Bumper', 4000);
  one.off();
  step();
  huntBar(app as unknown as HTMLElement, 'Bumper', 4000);
  one.off();
  expect(hud.names.has('hunting')).toBe(true);
});

it('does without a HUD, and without a hunt', () => {
  const none = huntBar(new Node() as unknown as HTMLElement, 'Bumper', 4000);
  none.watch(make({}));
  none.off();
  const b = huntBar(app as unknown as HTMLElement, 'Bumper', 4000);
  b.watch(make({ time: 5 }));
  step();
  expect(top.querySelector('.hutime')?.textContent).toBe('1:30');
});
