import { afterEach, expect, it, vi } from 'vitest';
import { inTurn } from './inTurn';

const frames: (() => void)[] = [];
vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f));
const tasks: (() => void)[] = [];
vi.stubGlobal('setTimeout', (f: () => void) => tasks.push(f));
/** A frame, and what was put off until it was over. */
const frame = (): void => {
  frames.shift()?.();
  while (tasks.length) tasks.shift()?.();
};
afterEach(() => {
  frames.length = 0;
  tasks.length = 0;
});
const did: number[] = [];
const steps = [1, 2, 3].map((n) => () => void did.push(n));

it('does the first step at once and then one after each frame, and says when all are done', async () => {
  did.length = 0;
  const end = vi.fn();
  const all = inTurn({ isConnected: true } as Node, steps).then(end);
  expect(did).toEqual([1]);
  frames.shift()?.(); // the frame that has the first to lay out does nothing else
  expect(did).toEqual([1]);
  tasks.shift()?.();
  expect(did).toEqual([1, 2]);
  expect(end).not.toHaveBeenCalled();
  frame();
  await all;
  expect(did).toEqual([1, 2, 3]);
  expect(frames).toHaveLength(0);
  expect(end).toHaveBeenCalledOnce();
});

it('stops when the page is closed', () => {
  did.length = 0;
  const on = { isConnected: true };
  void inTurn(on as Node, steps);
  on.isConnected = false;
  frame();
  frame();
  expect(did).toEqual([1]);
  expect(frames).toHaveLength(0);
});

it('leaves the rest of the steps when newer ones are done on the same page', () => {
  did.length = 0;
  const on = { isConnected: true } as Node;
  void inTurn(on, steps);
  void inTurn(
    on,
    [7, 8].map((n) => () => void did.push(n)),
  );
  while (frames.length) frame();
  expect(did).toEqual([1, 7, 8]);
});
