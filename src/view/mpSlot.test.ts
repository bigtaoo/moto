// §3.3.264: the online door comes whenever the relay answers. The time it had for that used to be 4 s, and a phone
// whose page was busy that long got no door at all: the answer was there, behind the timer.

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('../i18n/late', () => ({ loadLate: () => Promise.resolve(), tl: (k: string) => k }));

class Socket {
  static all: Socket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  said: string[] = [];
  shut = false;
  constructor() {
    Socket.all.push(this);
  }
  send(s: string): void {
    this.said.push(s);
  }
  close(): void {
    this.shut = true;
  }
  answer(): void {
    this.onopen?.();
    this.onmessage?.({ data: '{"type":"rooms","rooms":[]}' });
  }
}

const page = () => {
  const slot = { isConnected: true, put: [] as unknown[], replaceChildren: (b: unknown) => slot.put.push(b) };
  return { slot, body: { querySelector: () => slot } as unknown as HTMLElement };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  Socket.all = [];
  vi.stubGlobal('WebSocket', Socket);
  vi.stubGlobal('location', { protocol: 'https:', host: 'x', hostname: 'x', search: '' });
  vi.stubGlobal('document', { createElement: () => ({}) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('puts the door in when the answer comes, however slow the page was', async () => {
  const { fillMp } = await import('./mpSlot');
  const { slot, body } = page();
  fillMp(body, () => {});
  await vi.advanceTimersByTimeAsync(6000);
  expect(slot.put).toHaveLength(0);
  Socket.all[0]?.answer();
  await vi.advanceTimersByTimeAsync(0);
  expect(slot.put).toHaveLength(1);
  expect(Socket.all[0]?.said).toEqual(['{"type":"list"}']);
});

it('asks once while it waits, and again on the next visit after a no', async () => {
  const { fillMp } = await import('./mpSlot');
  const one = page();
  fillMp(one.body, () => {});
  const two = page();
  fillMp(two.body, () => {});
  expect(Socket.all).toHaveLength(1);
  Socket.all[0]?.onerror?.();
  await vi.advanceTimersByTimeAsync(0);
  expect([one.slot.put, two.slot.put]).toEqual([[], []]);
  fillMp(two.body, () => {});
  Socket.all[1]?.answer();
  await vi.advanceTimersByTimeAsync(0);
  expect(two.slot.put).toHaveLength(1);
});

it('gives up on a relay that never says anything, and can ask again', async () => {
  const { fillMp } = await import('./mpSlot');
  const { slot, body } = page();
  fillMp(body, () => {});
  await vi.advanceTimersByTimeAsync(31000);
  expect(Socket.all[0]?.shut).toBe(true);
  expect(slot.put).toHaveLength(0);
  fillMp(body, () => {});
  expect(Socket.all).toHaveLength(2);
});
