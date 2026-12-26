import { afterAll, describe, expect, it, vi } from 'vitest';

// src/errorReport.ts wires its page listeners and the long-task observer when it loads, so the page they
// wire to is stubbed first and the handlers are kept here to be called by hand (§3.3.98). Unstubbed after,
// as vitest's workers can share one global object.
const page = vi.hoisted(() => ({
  sent: [] as { name: string; data: Record<string, unknown> }[],
  heard: new Map<string, (e: unknown) => void>(),
  longTasks: null as null | ((list: { getEntries: () => { duration: number }[] }) => void),
}));
class FakeErrorEvent {
  constructor(
    readonly message: string,
    readonly error: unknown,
    readonly filename = 'https://x.test/assets/index-abc.js',
    readonly lineno = 12,
    readonly colno = 34,
  ) {}
}
vi.stubGlobal('addEventListener', (ev: string, f: (e: unknown) => void) => page.heard.set(ev, f));
vi.stubGlobal('ErrorEvent', FakeErrorEvent);
vi.stubGlobal(
  'PerformanceObserver',
  Object.assign(
    class {
      constructor(f: NonNullable<typeof page.longTasks>) {
        page.longTasks = f;
      }
      observe() {}
    },
    { supportedEntryTypes: ['longtask'] },
  ),
);
vi.mock('./platform', () => ({
  track: (name: string, data?: Record<string, unknown>) => {
    page.sent.push({ name, data: data ?? {} });
  },
  flushEarly: () => {},
}));
// not ./errStack itself: vitest gives the real module to whoever asks for a mock while it is still being fetched
const stacks = vi.hoisted(() => [] as { kind: string; n: number; stack: string }[]);
vi.mock('./collect', () => ({ collect: (_: string, d: (typeof stacks)[number]) => void stacks.push(d) }));
vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

const errs = await import('./errorReport');
const { loadErrors } = await import('./loadErrors');

afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const reports = (kind: string) => page.sent.filter((e) => e.name === 'error_report' && e.data.kind === kind);

describe('the error report', () => {
  it('says a boot that has not reached ready after 20 s is slow, at the stage it is stuck on', () => {
    expect(errs.bootStage()).toBe('script');
    errs.bootMark('bridge');
    vi.advanceTimersByTime(20_000);
    expect(reports('boot_slow').map((e) => e.data.stage)).toEqual(['bridge']);
  });

  it('reports a page error with what it was and where, and counts it in the window', () => {
    page.heard.get('error')!(new FakeErrorEvent('boom', new TypeError('boom')));
    page.heard.get('error')!({ message: 'not an ErrorEvent' }); // a resource's error event: not counted
    page.heard.get('unhandledrejection')!({ reason: new Error('nope') });
    expect(reports('js_error')).toHaveLength(1);
    expect(reports('unhandled_rejection')).toHaveLength(1);
    expect(reports('js_error')[0].data).toMatchObject({ screen: expect.any(String), stage: 'bridge', n: 1 });
    expect(errs.takeWindow()).toMatchObject({ js: 1, rej: 1 });
  });

  it('counts long tasks only while racing, and starts each window from nothing', () => {
    const list = { getEntries: () => [{ duration: 80 }, { duration: 120 }] };
    page.longTasks!(list);
    expect(errs.takeWindow()).toMatchObject({ lt: 0, ltMs: 0, ltMax: 0 });
    errs.countLongTasks(true);
    page.longTasks!(list);
    errs.glLost();
    loadErrors.n += 2;
    expect(errs.takeWindow()).toEqual({ js: 0, rej: 0, gl: 1, lt: 2, ltMs: 200, ltMax: 120, assets: 2 });
    expect(errs.takeWindow()).toEqual({ js: 0, rej: 0, gl: 0, lt: 0, ltMs: 0, ltMax: 0, assets: 0 });
    errs.countLongTasks(false);
    expect(reports('webgl_lost')).toHaveLength(1);
  });

  it('gives each kind its own fields', () => {
    errs.saveReadFailed();
    errs.saveCorrupt(true, 812);
    errs.saveWriteFailed();
    errs.frameThrew(new Error('in a frame'));
    errs.frameCrashed(new Error('again'), 30);
    errs.boardCapped('weekly', 99_999, 'over');
    errs.bootFailed();
    expect(reports('save_read')).toHaveLength(1);
    expect(reports('save_corrupt')[0].data).toMatchObject({ restored: true, len: 812 });
    expect(reports('save_write')).toHaveLength(1);
    expect(reports('js_error')[1].data).toMatchObject({ frame: true });
    expect(reports('frame_crash')[0].data).toMatchObject({ frames: 30 });
    expect(reports('board_cap')[0].data).toMatchObject({ board: 'weekly', score: 99_999, why: 'over' });
    expect(reports('boot_fail')).toHaveLength(1);
  });

  // P14: the report above went out at once and unchanged; the stack is an event of its own that follows it
  it('sends the stack of what was thrown after its report, for the reports that went out', async () => {
    await vi.waitFor(() => expect(stacks).toHaveLength(4));
    expect(stacks.map(({ kind, n }) => `${kind} ${n}`)).toEqual([
      'js_error 1',
      'unhandled_rejection 1',
      'js_error 2',
      'frame_crash 1',
    ]);
    for (const s of stacks) expect(s.stack).toMatch(/errorReport\.test\.ts:\d+:\d+/);
    expect(reports('js_error')[0].data).not.toHaveProperty('stack');
    errs.frameThrew(new Error('third'));
    errs.frameThrew(new Error('one too many'));
    page.heard.get('unhandledrejection')!({ reason: 'a string has no stack' });
    await vi.waitFor(() => expect(stacks).toHaveLength(5));
    await new Promise((ok) => setImmediate(ok));
    expect(stacks).toHaveLength(5);
    expect(stacks[4]).toMatchObject({ kind: 'js_error', n: 3 });
    expect(reports('js_error')).toHaveLength(3);
  });

  it('puts the boot stages on game_loaded and stops calling the boot slow', () => {
    errs.bootMark('save');
    errs.bootDone();
    expect(errs.bootStage()).toBe('ready');
    const loaded = page.sent.filter((e) => e.name === 'game_loaded');
    expect(loaded).toHaveLength(1);
    expect(Object.keys(loaded[0].data)).toEqual(
      expect.arrayContaining(['script_ms', 'bridge_ms', 'save_ms', 'ready_ms']),
    );
  });
});
