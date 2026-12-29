import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// S19 (§3.3.146): the results card's countdown to the next race. The tests run in node, so the few browser
// pieces it touches (frames, the document's input listeners, the button) are stand-ins.
const sent: { name: string; data?: Record<string, unknown> }[] = [];
vi.mock('../funnel', () => ({ event: (name: string, data?: Record<string, unknown>) => sent.push({ name, data }) }));

import { AUTO_MS, AutoNext, HOLD_MS } from './autoNext';
import { facts } from '../health';

let frames: ((t: number) => void)[] = [];
let now = 0;
const listeners = new Map<string, (e: Event) => void>();

function button() {
  const cls = new Set<string>();
  return {
    isConnected: true,
    classList: { add: (c: string) => cls.add(c), remove: (c: string) => cls.delete(c) },
    style: { setProperty: vi.fn() },
    querySelector: () => null,
    append: vi.fn(),
    has: (c: string) => cls.has(c),
  };
}

/** Run `n` frames `ms` apart. */
function step(n: number, ms = 1000 / 60) {
  for (let i = 0; i < n; i++) {
    now += ms;
    const due = frames;
    frames = [];
    for (const f of due) f(now);
  }
}

beforeEach(() => {
  frames = [];
  now = 0;
  sent.length = 0;
  listeners.clear();
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => frames.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = [];
  });
  vi.stubGlobal('document', {
    addEventListener: (n: string, f: (e: Event) => void) => listeners.set(n, f),
    removeEventListener: (n: string) => listeners.delete(n),
    createElement: () => ({ className: '', textContent: '' }),
  });
});
afterEach(() => vi.unstubAllGlobals());

function setup(waiting = { v: false }, telling = { v: false }) {
  const go = vi.fn();
  const a = new AutoNext(
    () => waiting.v,
    () => telling.v,
    go,
    () => 1,
  );
  const btn = button();
  a.arm({}, btn as unknown as HTMLButtonElement);
  return { a, go, btn, waiting };
}

describe('AutoNext', () => {
  it('waits for the card, then presses the button once after AUTO_MS', () => {
    const { go, btn, waiting } = setup({ v: true });
    step(600); // ten seconds of the total counting up: nothing yet
    expect(btn.has('auto')).toBe(false);
    expect(facts.auto).toBe('wait'); // §3.3.268: for whoever leaves meanwhile
    waiting.v = false;
    step(2);
    expect(btn.has('auto')).toBe(true);
    expect(facts.auto).toBe('run');
    step(Math.ceil(AUTO_MS / (1000 / 60)) - 2);
    expect(go).not.toHaveBeenCalled();
    step(3);
    expect(go).toHaveBeenCalledTimes(1);
    step(600);
    expect(go).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([{ name: 'auto_next', data: { how: 'auto', ms: AUTO_MS, n: 1 } }]);
    expect(listeners.size).toBe(0);
    expect(facts).not.toHaveProperty('auto');
  });

  it('runs while the beats are told, and keeps its last second for when they are done (§3.3.268)', () => {
    const telling = { v: true };
    const { go, btn } = setup({ v: false }, telling);
    step(2);
    expect(btn.has('auto')).toBe(true);
    step(900); // 15 s of beats: far past AUTO_MS
    expect(go).not.toHaveBeenCalled();
    telling.v = false;
    step(Math.floor(HOLD_MS / (1000 / 60)) - 2);
    expect(go).not.toHaveBeenCalled();
    step(4);
    expect(go).toHaveBeenCalledTimes(1);

    // beats that end inside the first five seconds cost it nothing
    const short = { v: true };
    const b = setup({ v: false }, short);
    step(200);
    short.v = false;
    step(Math.ceil(AUTO_MS / (1000 / 60)) - 200 + 2);
    expect(b.go).toHaveBeenCalledTimes(1);
  });

  it('stops for good on a tap or a key, and says whether the countdown had begun', () => {
    const { go } = setup();
    step(60);
    listeners.get('pointerdown')?.({} as Event);
    step(600);
    expect(go).not.toHaveBeenCalled();
    expect(sent[0].data?.how).toBe('stop');

    const early = setup({ v: true });
    step(30);
    listeners.get('keydown')?.({ repeat: false } as unknown as Event);
    early.waiting.v = false;
    step(600);
    expect(early.go).not.toHaveBeenCalled();
    expect(sent[1].data?.how).toBe('early');
  });

  it("ignores a held key's repeats", () => {
    const { go } = setup();
    step(10);
    listeners.get('keydown')?.({ repeat: true } as unknown as Event);
    step(400);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('does not start again when the same result is drawn again', () => {
    const { a, go, btn } = setup();
    const key = {};
    a.arm(key, btn as unknown as HTMLButtonElement);
    step(30);
    listeners.get('wheel')?.({} as Event);
    a.arm(key, btn as unknown as HTMLButtonElement); // back from the garage: same result
    step(600);
    expect(go).not.toHaveBeenCalled();
    expect(frames).toHaveLength(0);
  });

  it('takes a long gap between frames (a tab in the background) as a short one', () => {
    const { go } = setup();
    step(2);
    step(1, 60_000);
    expect(go).not.toHaveBeenCalled();
    step(400);
    expect(go).toHaveBeenCalledTimes(1);
  });
});
