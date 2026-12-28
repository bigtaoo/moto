import { describe, expect, it, vi } from 'vitest';

// §3.3.268: the trail of buttons, and the sessions that used to say nothing: a Bridge that answers too late, a page
// gone before the save was read, a purchase that failed without a word why.

const button = (id: string, cls: string[] = [], dataset: Record<string, string> = {}): Element => {
  const b = { id, tagName: 'BUTTON', classList: cls, dataset };
  return { closest: () => b } as unknown as Element;
};
const nothing = { closest: () => null } as unknown as Element;

async function fresh(screen = 'garage') {
  vi.resetModules();
  const h = await import('./health');
  const t = await import('./trail');
  h.where.screen = () => screen;
  const start = t.hearTaps;
  return { ...h, trail: t.trail, tapped: (el: Element) => h.ear.tap(el, h.where.screen()), start };
}

describe('the trail', () => {
  it('names controls by id, or class and data, counts repeats, and says when the screen changes', async () => {
    const h = await fresh();
    h.tapped(button('go')); // before the trail's chunk is in: it waits, and is not lost
    expect(h.standing()).toMatchObject({ taps: 1 });
    h.start();
    h.tapped(button('', ['card', 'up'], { k: 'speed' }));
    h.tapped(button('', ['card', 'up'], { k: 'speed' }));
    h.where.screen = () => 'results';
    h.tapped(button('next'));
    expect(h.trail()).toBe('garage:go>up.speed*2>results:next');
    expect(h.standing()).toMatchObject({ taps: 4, miss: 0, trail: h.trail() });
  });

  it('counts a tap on nothing as a miss, except in a race, where the whole screen is the control', async () => {
    const h = await fresh();
    h.start();
    h.tapped(nothing);
    expect(h.standing().miss).toBe(1);
    h.where.screen = () => 'race';
    h.tapped(nothing);
    expect(h.standing().miss).toBe(1);
    expect(h.ear.trail()).toEqual({});
  });

  it('keeps the latest within the length a field may have, and never a text', async () => {
    const h = await fresh();
    h.start();
    for (let i = 0; i < 40; i++) h.tapped(button(`button-number-${i % 7}`));
    h.tapped(button('Ann Onymous'));
    expect(h.trail().length).toBeLessThanOrEqual(96);
    expect(h.trail()).toMatch(/>button$/);
  });
});

type Sent = { name: string; data: Record<string, unknown> };
async function host(init: () => Promise<unknown>) {
  vi.resetModules();
  const sent: Sent[] = [];
  const bridge = {
    initialize: init,
    EVENT_NAME: {},
    platform: { id: 'playgama', on: () => {} },
    analytics: {
      send: (name: string, data: Record<string, unknown>) => sent.push({ name, data }),
    },
    advertisement: { on: () => {} },
  };
  vi.stubGlobal('window', { bridge, location: { search: '' } });
  return { p: await import('./platform'), sent };
}

describe('sessions that used to be silent', () => {
  it('a Bridge that answers after the game gave up on it still carries the events, and nothing else', async () => {
    vi.useFakeTimers();
    try {
      let up = (): void => {};
      const { p, sent } = await host(() => new Promise<void>((ok) => (up = ok)));
      const boot = p.initPlatform();
      await vi.advanceTimersByTimeAsync(8100);
      await boot;
      expect(p.initFail).toMatchObject({ why: 'late' });
      p.flushEarly();
      p.track('one');
      p.track('two');
      expect(sent).toEqual([]);
      up();
      await vi.advanceTimersByTimeAsync(1);
      p.track('three');
      expect(sent.map((e) => e.name)).toEqual(['one', 'two', 'three']);
      expect(p.live()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a Bridge that refuses says error, and one whose script never loaded says missing', async () => {
    const a = await host(() => Promise.reject(new Error('no')));
    await a.p.initPlatform();
    expect(a.p.initFail).toMatchObject({ why: 'error' });
    vi.resetModules();
    vi.stubGlobal('window', { location: { search: '' } });
    const p = await import('./platform');
    await p.initPlatform();
    expect(p.initFail).toMatchObject({ why: 'missing' });
  });

  it('what is held before the save is read goes out when the page goes out of sight, and later ones still wait', async () => {
    const { p, sent } = await host(() => Promise.resolve());
    await p.initPlatform();
    p.track('session_end');
    expect(sent).toEqual([]);
    p.flushEarly(true);
    expect(sent.map((e) => e.name)).toEqual(['session_end']);
    p.track('later');
    expect(sent.length).toBe(1);
    p.flushEarly();
    expect(sent.map((e) => e.name)).toEqual(['session_end', 'later']);
  });

  it('a page that goes out of sight between the save and the first frame does not shut the queue again', async () => {
    const { p, sent } = await host(() => Promise.resolve());
    await p.initPlatform();
    p.flushEarly(); // the save is read
    p.flushEarly(true); // out of sight, and the game is not up yet
    p.track('game_loaded');
    expect(sent.map((e) => e.name)).toEqual(['game_loaded']);
  });
});
