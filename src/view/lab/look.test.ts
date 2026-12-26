import { expect, it, vi } from 'vitest';
import { mark, toBench } from './look';

class Tile {
  dataset: { id: string };
  is: Set<string>;
  pressed: string | null;
  constructor(id: string, on: boolean, tile = true) {
    this.dataset = { id };
    this.is = new Set(on ? ['on', 'has'] : ['has']);
    this.pressed = tile ? String(on) : null;
  }
  classList = {
    contains: (c: string): boolean => this.is.has(c),
    toggle: (c: string, on: boolean): void => void (on ? this.is.add(c) : this.is.delete(c)),
  };
  hasAttribute = (): boolean => this.pressed !== null;
  setAttribute = (_: string, v: string): void => void (this.pressed = v);
}

it('moves the frame from the tile looked at to the one tapped, and touches no other', () => {
  const all = [new Tile('r0', true), new Tile('r1', false), new Tile('w2', false), new Tile('w2', false, false)];
  mark({ querySelectorAll: () => all } as unknown as HTMLElement, 'w2');
  expect(all.map((b) => b.is.has('on'))).toEqual([false, false, true, true]);
  expect(all.map((b) => b.pressed)).toEqual(['false', 'false', 'true', null]);
  expect(all.every((b) => b.is.has('has'))).toBe(true);
});

it('scrolls to the bench after the next frame, not in the tap', async () => {
  const frames: (() => void)[] = [];
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f));
  const scrollIntoView = vi.fn();
  toBench({ scrollIntoView } as unknown as HTMLElement);
  expect(scrollIntoView).not.toHaveBeenCalled();
  frames[0]();
  await new Promise((r) => setTimeout(r));
  expect(scrollIntoView).toHaveBeenCalledOnce();
});
