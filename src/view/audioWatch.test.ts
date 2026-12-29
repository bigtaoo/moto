import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// §3.3.268: iOS takes the sound away for a call or another app; what the game says about it.
const sent = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock('../platform', () => ({ track: (name: string, d: Record<string, unknown>) => sent.push({ name, ...d }) }));

class Ctx extends EventTarget {
  state = 'suspended';
  to(s: string): void {
    this.state = s;
    this.dispatchEvent(new Event('statechange'));
  }
}
let ctx: Ctx;
let quiet = false;
const was = globalThis.document;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  sent.length = 0;
  quiet = false;
  Object.assign(globalThis, { document: { ...was, hidden: false } });
  ctx = new Ctx();
  const { watchAudio } = await import('./audioWatch');
  watchAudio(ctx as unknown as AudioContext, () => quiet);
});
afterEach(() => {
  vi.useRealTimers();
  Object.assign(globalThis, { document: was });
});
const said = () => sent.map((e) => `${e.from}:${e.state}`);

it('says nothing of a sound that starts, or that the game itself stops', () => {
  ctx.to('running');
  quiet = true;
  ctx.to('suspended');
  quiet = false;
  ctx.to('running');
  vi.advanceTimersByTime(5000);
  expect(said()).toEqual([]);
});

it('says the first tap did not start it, and that it came up later', () => {
  vi.advanceTimersByTime(2100);
  ctx.to('running');
  expect(said()).toEqual(['unlock:suspended', 'back:running']);
});

it('says the system took it away and how long for, six events at the most', () => {
  for (let i = 0; i < 6; i++) {
    ctx.to('running');
    ctx.to('interrupted');
    vi.advanceTimersByTime(3000);
  }
  expect(said().slice(0, 3)).toEqual(['system:interrupted', 'back:running', 'system:interrupted']);
  expect(Number(sent[1].ms)).toBeGreaterThanOrEqual(2999);
  expect(sent.length).toBe(6);
});
