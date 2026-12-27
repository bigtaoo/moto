// T03 (§3.3.119): launch mode's round (src/app/launchMode.ts) had no test. A tiny stand-in DOM (no DOM
// library in this repo's tests) is enough for what it does: write its overlay, find its parts by class, put
// the card up and take it down. The launch sim is the real one; its view, the sound and the host are not.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave } from '../meta';
import { LAUNCH } from '../sim/launch';

/** An element: classes, children by tag and class from innerHTML, and nothing more. */
class El {
  readonly classes = new Set<string>();
  readonly classList = {
    add: (...c: string[]) => {
      for (const x of c) this.classes.add(x);
    },
    remove: (...c: string[]) => {
      for (const x of c) this.classes.delete(x);
    },
    toggle: (c: string, on?: boolean) => ((on ?? !this.classes.has(c)) ? this.classes.add(c) : this.classes.delete(c)),
    contains: (c: string) => this.classes.has(c),
  };
  style: Record<string, string> = {};
  textContent = '';
  children: El[] = [];
  parent: El | null = null;
  disabled = false;
  offsetWidth = 0;
  onclick: (() => void) | null = null;
  html = '';
  constructor(readonly tagName: string) {}
  set className(v: string) {
    this.classes.clear();
    for (const c of v.split(/\s+/)) if (c) this.classes.add(c);
  }
  get className(): string {
    return [...this.classes].join(' ');
  }
  set innerHTML(h: string) {
    this.html = h;
    this.children = [];
    for (const m of h.matchAll(/<(\w+)([^>]*)>/g)) {
      const c = new El(m[1].toUpperCase());
      c.className = /class="([^"]*)"/.exec(m[2])?.[1] ?? '';
      this.appendChild(c);
    }
  }
  get innerHTML(): string {
    return this.html;
  }
  appendChild(c: El): El {
    c.parent = this;
    this.children.push(c);
    return c;
  }
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = null;
  }
  addEventListener(): void {}
  querySelector(sel: string): El | null {
    for (const c of this.children) {
      const hit = sel.startsWith('.') ? c.classes.has(sel.slice(1)) : c.tagName === sel.toUpperCase();
      if (hit) return c;
      const deeper = c.querySelector(sel);
      if (deeper) return deeper;
    }
    return null;
  }
}

const host = vi.hoisted(() => ({
  saved: 0,
  events: [] as { name: string; data?: unknown }[],
  ready: false,
  pays: true,
  music: [] as unknown[],
  listeners: new Map<string, Set<(e: unknown) => void>>(),
  disposed: 0,
}));
vi.mock('../saveStore', async (orig) => {
  const m = await orig<typeof import('../saveStore')>();
  const store = new m.SaveStore();
  store.write = () => {
    host.saved++;
  };
  return { ...m, store };
});
vi.mock('../funnel', () => ({ event: (name: string, data?: unknown) => host.events.push({ name, data }) }));
vi.mock('../view/launch', () => ({
  LaunchView: class {
    show() {}
    update() {}
    screenOf() {}
    dispose() {
      host.disposed++;
    }
  },
}));
vi.mock('../view/env', () => ({ ENVS: {} }));
vi.mock('../view/audio', () => ({
  sfx: { coin: () => undefined },
  music: (t: unknown) => host.music.push(t),
  raceTrack: () => 'race',
  titleTrack: () => 'title',
}));
// once, with the lab's part in it: src/raceStore.test.ts
vi.mock('../raceEnd', async () => {
  const { storeSave } = await import('../meta');
  return { raceOver: async (s: Parameters<typeof storeSave>[0]) => (storeSave(s), { base: true, notes: [] }) };
});
vi.mock('../haptics', () => ({ buzz: () => undefined }));
vi.mock('../view/icons', () => ({ icon: () => '' }));
vi.mock('../platform', () => ({
  rewardedReady: () => host.ready,
  showRewarded: () => Promise.resolve(host.pays),
}));
vi.mock('../telemetry', () => ({ adOffer: () => undefined }));
vi.mock('../i18n', () => ({ t: (k: string) => k, money: (n: number) => `$${n}` }));
vi.mock('../i18n/late', () => ({ tl: (k: string) => k }));

vi.stubGlobal('document', { getElementById: () => null, createElement: (tag: string) => new El(tag.toUpperCase()) });
vi.stubGlobal('innerWidth', 800);
vi.stubGlobal('addEventListener', (type: string, fn: (e: unknown) => void) => {
  if (!host.listeners.has(type)) host.listeners.set(type, new Set());
  host.listeners.get(type)?.add(fn);
});
vi.stubGlobal('removeEventListener', (type: string, fn: (e: unknown) => void) => host.listeners.get(type)?.delete(fn));

/** X02: what the lab made of the round, for the note at the foot. */
const unpaid = vi.fn();

const { LaunchMode } = await import('./launchMode');

const key = (type: string, code: string) => {
  const e = { type, code, repeat: false, preventDefault: () => undefined };
  for (const fn of host.listeners.get(type) ?? []) fn(e);
};

function open() {
  const save = parseSave(null);
  save.cash = 0;
  const app = new El('DIV');
  const hide = { visible: true };
  const stage = { envNow: 'env0', setEnv: vi.fn() };
  const done = vi.fn();
  const m = new LaunchMode(stage as never, hide as never, save, app as unknown as HTMLElement, done, unpaid);
  const root = app.children[0];
  const l = () => (m as unknown as { l: { z: number } }).l;
  /** Let go just before the lip (the sweet spot) and play the round out, up to its card. */
  const play = () => {
    for (let i = 0; i < 2000 && !root.querySelector('.lcard'); i++) {
      if (l().z >= LAUNCH.lip - LAUNCH.sweet * 2) {
        key('keydown', 'Space');
        key('keyup', 'Space');
      }
      m.frame(0.05);
    }
  };
  return { m, save, app, root, hide, stage, done, play };
}

beforeEach(() => {
  unpaid.mockClear();
  host.saved = 0;
  host.events.length = 0;
  host.ready = false;
  host.pays = true;
  host.music.length = 0;
  host.listeners.clear();
  host.disposed = 0;
});

describe('launch mode', () => {
  it('puts its overlay up over the hidden race and reports the round', () => {
    const { root, hide } = open();
    expect(root.classes.has('launch')).toBe(true);
    expect(hide.visible).toBe(false);
    expect(host.music).toEqual(['race']);
    for (const c of ['.lx', '.lzone', '.lsweet', '.ld', '.lp', '.lmeter']) expect(root.querySelector(c)).not.toBeNull();
    expect(host.events).toEqual([{ name: 'launch_start', data: { round: 1 } }]);
  });

  it('plays a round to its card, pays it into the save once and keeps the best', async () => {
    const { root, save, play } = open();
    play();
    const card = root.querySelector('.lcard');
    expect(card).not.toBeNull();
    const end = host.events.find((e) => e.name === 'launch_end')?.data as { cash: number; score: number };
    expect(end).toBeDefined();
    expect(save.cash).toBe(end.cash);
    expect(save.launchBest).toBe(end.score);
    expect(host.saved).toBe(1);
    expect(root.querySelector('.ld')?.textContent).toBe('unitM'); // the i18n mock returns the key; the metres go through t('unitM') (§3.3.120)
    expect(card?.querySelector('.double')).toBeNull(); // no ad ready, no offer
    await Promise.resolve();
    expect(unpaid.mock.calls).toEqual([[{ base: true, notes: [] }]]); // X02: its card has no rows to say it in
  });

  it('doubles the pay for an ad, once', async () => {
    host.ready = true;
    const { root, save, play } = open();
    play();
    const end = host.events.find((e) => e.name === 'launch_end')?.data as { cash: number };
    expect(end.cash).toBeGreaterThan(0);
    const dbl = root.querySelector('.double');
    expect(dbl).not.toBeNull();
    expect(host.saved).toBe(1);
    dbl?.onclick?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(save.cash).toBe(end.cash * 2);
    expect(host.saved).toBe(2);
    expect(root.querySelector('.double')).toBeNull(); // offered once
  });

  it('Again starts a new round on a new field; the cross takes it all down', () => {
    const { root, hide, stage, done, play } = open();
    play();
    root.querySelector('.lagain')?.onclick?.();
    expect(root.querySelector('.lcard')).toBeNull();
    expect(host.events.filter((e) => e.name === 'launch_start')).toHaveLength(2);
    root.querySelector('.lx')?.onclick?.();
    expect(hide.visible).toBe(true);
    expect(stage.setEnv).toHaveBeenCalledWith('env0');
    expect(done).toHaveBeenCalled();
    expect(root.parent).toBeNull();
    expect(host.music[host.music.length - 1]).toBe('title');
    expect([...host.listeners.values()].every((s) => s.size === 0)).toBe(true);
  });
});
