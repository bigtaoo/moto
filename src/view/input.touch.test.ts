// The finger on the road (view/input.ts Controls): steering, the second finger's slap, and what happens when
// the browser never says that a finger went up (§3.3.268).
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { Controls } from './input';

type L = (e: unknown) => void;
const target = () => {
  const ls = new Map<string, L[]>();
  return {
    addEventListener: (n: string, f: L) => void ls.set(n, [...(ls.get(n) ?? []), f]),
    fire: (n: string, e: unknown = {}) => ls.get(n)?.forEach((f) => f(e)),
  };
};
let now = 0;
let win: ReturnType<typeof target> & { focus: () => void };
let doc: ReturnType<typeof target> & { hidden: boolean };
let el: ReturnType<typeof target> & { style: object; focus: () => void };
let c: Controls;

const ev = (pointerId: number, x: number, more = {}) => ({
  pointerId,
  clientX: x,
  clientY: 300,
  button: 0,
  pointerType: 'touch',
  isPrimary: true,
  ...more,
});
const down = (id: number, x: number, more = {}) => el.fire('pointerdown', ev(id, x, more));
const move = (id: number, x: number) => win.fire('pointermove', ev(id, x));
const up = (id: number, x: number) => win.fire('pointerup', ev(id, x));
/** A swipe from x to x + dx: past the tap's travel first, then the rest. */
const swipe = (id: number, x: number, dx: number) => {
  move(id, x + Math.sign(dx) * 20);
  move(id, x + Math.sign(dx) * 20 + dx);
};

beforeEach(() => {
  now = 1000;
  win = { ...target(), focus: () => {} };
  doc = { ...target(), hidden: false };
  el = { ...target(), style: {}, focus: () => {} };
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  c = new Controls(
    el as unknown as HTMLElement,
    () => 0,
    () => [-5, 5],
    () => 40,
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a finger on the road', () => {
  it('steers, and a tap slaps', () => {
    down(1, 100);
    swipe(1, 100, 80);
    expect(c.targetX).toBeCloseTo(2);
    now += 500;
    up(1, 200);
    expect(c.attack).toBe(false);
    down(2, 100);
    now += 50;
    up(2, 100);
    expect(c.attack).toBe(true);
  });

  it('a second finger slaps while the first one steers on', () => {
    down(1, 100);
    swipe(1, 100, 80);
    down(2, 300, { isPrimary: false });
    expect(c.attack).toBe(true);
    move(1, 80);
    expect(c.targetX).toBeCloseTo(-1);
  });
});

describe('a finger whose going up was never heard of', () => {
  it('does not keep the next one from steering', () => {
    down(1, 100);
    swipe(1, 100, 80);
    // no pointerup, no pointercancel: the next touch is the only one on the glass, so it is a primary one
    now += 3000;
    down(2, 100);
    expect(c.attack).toBe(false);
    swipe(2, 100, -80);
    expect(c.targetX).toBeCloseTo(0);
  });

  it('is let go when the page loses the player: no haymaker wound up for good', () => {
    down(1, 100);
    now += 3000;
    expect(c.charge).toBe(true);
    win.fire('blur');
    expect(c.charge).toBe(false);
  });

  it('a touch the system took away is not a tap', () => {
    down(1, 100);
    now += 50;
    win.fire('pointercancel', ev(1, 100));
    expect(c.attack).toBe(false);
  });
});
