// X01: storage that will not take the save, seen from the player's side: the note comes once, the sign stays in the
// title's corner, and both go with the first write that lands -- with the real store and the real views on a page
// of a few hand-made elements.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// the load note's reload waits for it (§3.3.265), and it brings the telemetry and its timers along
vi.mock('../raceEnd', () => ({ paidUp: async () => {} }));

class El {
  className = '';
  innerHTML = '';
  textContent = '';
  disabled = false;
  onclick: (() => void) | null = null;
  children: El[] = [];
  parent: El | null = null;
  attrs: Record<string, string> = {};
  constructor(cls = '') {
    this.className = cls;
  }
  get classList() {
    const all = () => this.className.split(' ').filter(Boolean);
    const set = (c: string, on: boolean) => {
      this.className = [...all().filter((x) => x !== c), ...(on ? [c] : [])].join(' ');
    };
    return {
      contains: (c: string) => all().includes(c),
      add: (c: string) => set(c, true),
      remove: (c: string) => set(c, false),
      toggle: (c: string, on: boolean) => set(c, on),
    };
  }
  get firstElementChild() {
    return this.children[0];
  }
  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
  }
  append(...els: El[]) {
    for (const e of els) {
      e.parent = this;
      this.children.push(e);
    }
  }
  appendChild(e: El) {
    this.append(e);
  }
  after(e: El) {
    this.parent?.append(e);
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = null;
  }
  find(cls: string): El | null {
    for (const c of this.children) {
      const hit = c.classList.contains(cls) ? c : c.find(cls);
      if (hit) return hit;
    }
    return null;
  }
}

const KEY = 'dummy-brawl-v1';
let disk: Map<string, string>;
let full: boolean;
let body: El;
let corner: El;
/** Something open over the title: a page, the settings. */
let over: boolean;

/** What titleInfo leaves in the corner; drawing the card again wipes the rest. */
function drawCorner(): void {
  corner.children = [];
  corner.append(new El('iconbtn optsgo'));
}

async function start() {
  vi.resetModules();
  const { store } = await import('../saveStore');
  const { saveMark } = await import('./saveMark');
  const { setScreen } = await import('../funnel');
  await import('./saveNote'); // in, so that the marks below come within a tick
  await (await import('../i18n/late')).loadLate();
  const told = vi.fn();
  store.onWriteFailed = told;
  const shown = () => !!body.find('savenote')?.classList.contains('on');
  return {
    store,
    told,
    setScreen,
    shown,
    marked: () => !!corner.find('savemark'),
    text: () => body.find('savenote')?.children[0].textContent,
    tap: (cls: string) => (body.find(cls) ?? corner.find(cls))?.onclick?.(),
    /** Draw the title card, as titleCard.ts does. */
    card: () => {
      drawCorner();
      saveMark();
    },
    tick: (ms = 600) => vi.advanceTimersByTimeAsync(ms),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  disk = new Map([[KEY, 'race 20']]);
  full = false;
  over = false;
  body = new El();
  corner = new El();
  drawCorner();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error('QuotaExceededError');
      disk.set(k, v);
    },
  });
  vi.stubGlobal('document', {
    body,
    createElement: () => new El(),
    querySelector: (s: string) => {
      if (s === '.savemark') return corner.find('savemark');
      if (s === '#titleinfo .optsgo') return corner.find('optsgo');
      return over ? new El() : null;
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a save that is not kept (X01)', () => {
  it('says so once, keeps a sign on the title, and takes both away when a write lands', async () => {
    const g = await start();
    full = true;
    g.setScreen('results');
    g.store.write('race 21');
    await g.tick();
    expect([g.shown(), g.text()]).toEqual([true, expect.stringContaining('unsaved progress is lost')]);
    g.tap('shut');
    expect(g.shown()).toBe(false);
    // the next race does not go through either: no second note, and the sign is on every drawing of the card
    g.setScreen('race');
    g.store.write('race 22');
    g.setScreen('title');
    g.card();
    await g.tick(5000);
    g.card();
    await g.tick();
    expect([g.shown(), g.marked(), g.told.mock.calls]).toEqual([false, true, [['save']]]);
    expect([disk.get(KEY), g.store.last]).toEqual(['race 20', 'race 22']);
    // the sign opens the note again
    g.tap('savemark');
    expect(g.shown()).toBe(true);
    full = false;
    g.store.write('race 23');
    await g.tick();
    expect([g.shown(), g.marked(), body.children.length]).toEqual([false, false, 0]);
    expect(disk.get(KEY)).toBe(g.store.last);
    g.card();
    await g.tick();
    expect(g.marked()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('"try again" writes what is owed, with no race in between', async () => {
    const g = await start();
    full = true;
    g.store.write('race 21');
    g.card();
    await g.tick();
    g.tap('again');
    await g.tick();
    expect([g.shown(), g.marked(), body.find('savenote')?.classList.contains('no')]).toEqual([true, true, true]);
    full = false;
    g.tap('again');
    await g.tick();
    expect([g.shown(), g.marked(), disk.get(KEY)]).toEqual([false, false, 'race 21']);
  });

  it('waits for a race or an open page to be over, and one that was read does not come back after a race', async () => {
    const g = await start();
    full = true;
    g.setScreen('race');
    g.store.write('race 21');
    await g.tick(3000);
    expect(g.shown()).toBe(false);
    g.setScreen('title');
    over = true;
    await g.tick();
    expect(g.shown()).toBe(false);
    over = false;
    await g.tick(1000);
    expect(g.shown()).toBe(true);
    // a second on screen is not a read: it comes back once
    g.setScreen('race');
    await g.tick();
    expect(g.shown()).toBe(false);
    g.setScreen('results');
    await g.tick(6000);
    expect(g.shown()).toBe(true);
    g.setScreen('race');
    await g.tick();
    g.setScreen('results');
    await g.tick(2000);
    expect(g.shown()).toBe(false);
  });

  it('does not say progress is lost when only the backup copy did not go through', async () => {
    const g = await start();
    full = true;
    g.store.slot('bak', 'race 20');
    g.card();
    await g.tick();
    expect([g.shown(), g.marked(), g.text()]).toEqual([true, true, expect.stringContaining('progress is saved')]);
    full = false;
    g.store.write('race 21');
    await g.tick();
    expect([g.marked(), disk.get(`${KEY}-bak`), disk.get(KEY)]).toEqual([false, 'race 20', 'race 21']);
  });
});
