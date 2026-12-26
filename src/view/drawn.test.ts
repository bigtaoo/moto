import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { drawn, held, yields } from './drawn';

const button = (up = true) => ({ isConnected: up, focus: vi.fn() });
const as = (b: ReturnType<typeof button>): HTMLElement => b as unknown as HTMLElement;
beforeEach(() => void vi.stubGlobal('document', { activeElement: null }));
afterEach(() => {
  drawn(null);
  while (yields());
  vi.unstubAllGlobals();
});

it('takes two frames from the scene for a page that was drawn', () => {
  expect(yields()).toBe(false);
  drawn();
  drawn();
  expect([yields(), yields(), yields()]).toEqual([true, true, false]);
});

it('moves the focus in a task before that frame, or in it if the frame is first, to the last button that was named', () => {
  const [a, b] = [button(), button()];
  drawn(as(a));
  drawn(as(b));
  drawn(); // more of the page came
  expect(held()).toBe(b);
  expect(b.focus).not.toHaveBeenCalled();
  yields();
  expect(a.focus).not.toHaveBeenCalled();
  expect(b.focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
  expect(held()).toBeNull();
});

it('leaves a button alone that is gone by then', () => {
  const b = button(false);
  drawn(as(b));
  expect(yields()).toBe(true);
  expect(b.focus).not.toHaveBeenCalled();
});
