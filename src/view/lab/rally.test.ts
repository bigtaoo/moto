// G12: the rally's page and the way from it into a race and back, on as much of a page as they touch: one green
// button at a time, the run stored at every step, and what the race is handed.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Free, freeHook } from '../../free';
import { money } from '../../i18n';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import { coreOf } from '../../lab/core/state';
import { MODS } from '../../lab/rally/mods';
import * as R from '../../lab/rally/rules';
import { rallyOf } from '../../lab/rally/run';
import { LEVELS } from '../../lab/rally/table';
import { parseSave, type Save } from '../../meta';
import type { SideCtx } from '../../sideRaces';
import type { World } from '../../sim/world';
import { createElement, GHead } from './ghead.fake';

const h = vi.hoisted(() => ({
  events: [] as string[],
  /** Over the whole file: an offer is told once a session (./labAd.ts). */
  offers: 0,
  ready: true,
  ad: (): Promise<boolean> => Promise.resolve(true),
  page: null as unknown,
  closed: 0,
  stored: [] as string[],
}));
for (const css of ['rally', 'gear', 'box']) vi.doMock(`../../style.${css}.css`, () => ({}));
vi.mock('../../cues', () => ({ cue: () => {} }));
vi.mock('../../funnel', () => ({ event: (n: string) => void (h.events.push(n), n === 'ad_offer' && h.offers++) }));
vi.mock('../../platform', () => ({ rewardedReady: () => h.ready, showRewarded: () => h.ad() }));
vi.mock('../../raceEnd', () => ({ raceOver: (s: Save) => (h.stored.push(JSON.stringify(s)), Promise.resolve({})) }));
vi.mock('../../dailyDay', () => ({ dailyScore: () => ({ total: 1000 }) }));
vi.mock('../../meta', async (real) => ({
  ...(await real<typeof import('../../meta')>()),
  storeSave: (s: Save) => h.stored.push(JSON.stringify(s)),
}));
vi.mock('../thumbsLater', () => ({ fill: () => {} }));
vi.mock('../rivalsLoad', () => ({ rivals: () => null, loadRivals: () => Promise.resolve() }));
vi.mock('./lobbyPage', () => ({ closeLobby: () => {} }));
vi.mock('./rows', () => ({ makeRows: () => ({}) }));
// §3.3.217: whether the page came by itself, at the end of a race; the wait is src/view/arm.test.ts's
const late = vi.hoisted(() => [] as boolean[]);
vi.mock('../arm', () => ({
  armer: (l: boolean) => {
    late.push(l);
    return () => {};
  },
}));
/** Its own test is ./sure.test.ts: here the second tap is the one that does it. */
let asked = 0;
vi.mock('./sure', () => ({ sure: () => ++asked % 2 === 0 }));
vi.mock('../inTurn', () => import('../patch.fake'));
vi.mock('../patch', () => import('../patch.fake'));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../subpage', () => ({ openPage: () => h.page }));

interface Button {
  cls: string[];
  dataset: Record<string, string>;
  text: string;
  textContent: string;
  disabled: boolean;
  classList: { contains(c: string): boolean; add(c: string): void };
  onclick?: () => void;
  focus(): void;
}
/** An element whose buttons are read out of its own HTML. */
class El {
  buttons: Button[] = [];
  private html = '';
  get innerHTML(): string {
    return this.html;
  }
  set innerHTML(s: string) {
    this.html = s;
    this.buttons = [...s.matchAll(/<button class="([^"]*)"([^>]*)>(.*?)<\/button>/gs)].map((m) => {
      const cls = m[1].split(' ');
      return {
        cls,
        dataset: Object.fromEntries([...m[2].matchAll(/data-(\w+)="([^"]*)"/g)].map((d) => [d[1], d[2]])),
        text: m[3],
        textContent: '',
        disabled: / disabled/.test(m[2]),
        classList: { contains: (c) => cls.includes(c), add: (c) => void cls.push(c) },
        focus: () => {},
      };
    });
  }
  querySelectorAll(sel: string): Button[] {
    const cls = sel.split('.')[1];
    return cls ? this.buttons.filter((b) => b.cls.includes(cls)) : this.buttons;
  }
  querySelector(sel: string): unknown {
    if (sel === '.rarows') return { replaceChildren: () => {} };
    return sel.split(', ').flatMap((s) => this.querySelectorAll(s))[0] ?? null;
  }
}

const { levelHtml, open, overHtml, runHtml } = await import('./rallyPage');
await Promise.all(['rally', 'gear', 'box', 'core', 'lobby'].map((d) => loadWords(d as 'rally')).concat(loadLate()));

const flush = () => new Promise((r) => setTimeout(r));
const NOW = Date.now();
const make = (clear = 0, cash = 10_000): Save =>
  parseSave(JSON.stringify({ v: 7, races: 40, cash, lab: { rally: { clear } } }));
let body: El;
let changed: number;
let back: { onclick?: () => void };
let head: GHead;
let outer: { onclick?: (e: unknown) => void };

function pageOf(): void {
  body = new El();
  back = {};
  head = new GHead();
  const el = {
    classList: { add: () => {} },
    querySelectorAll: () => body.buttons,
    querySelector: (s: string) => (s === '.rally' ? body : s === '.back' ? back : s === '.ghead' ? head : null),
  };
  outer = el as typeof outer;
  h.page = { el, close: () => h.closed++ };
}
async function show(s: Save): Promise<void> {
  pageOf();
  open({
    app: { querySelector: () => null } as unknown as HTMLElement,
    save: s,
    changed: () => changed++,
    go: () => {},
  });
  await flush();
  await flush();
}
const tap = (cls: string, n = 0): void => {
  const b = body.querySelectorAll(`.${cls}`)[n];
  if (!b || b.disabled) throw new Error(`no ${cls} to tap in ${body.innerHTML}`);
  b.onclick?.();
};
const has = (cls: string): number => body.querySelectorAll(`.${cls}`).length;
const greens = (): number => has('primary');

/** The director's side of a race: what it was given, and what became of it. */
const went = { f: null as Free | null, home: 0, next: 0 };
const side = (save: Save): SideCtx =>
  ({ save, shown: () => {}, home: () => went.home++, next: () => went.next++ }) as unknown as SideCtx;
const world = (place: number): World => ({ player: { place } }) as unknown as World;
/** Ride the stage the page has just started, and be shown its results. */
async function flag(s: Save, place = 1, falls = 0): Promise<void> {
  const f = went.f?.rally;
  if (!f) throw new Error('no race');
  f.opts(s);
  pageOf();
  f.done(side(s), world(place), falls);
  await flush();
}
const pickPlain = (s: Save): void => {
  const offer = R.offerOf(s, []) ?? [];
  const n = offer.findIndex((i) => !MODS[i].deed && !MODS[i].curse && !MODS[i].purse);
  tap('ramod', Math.max(0, n));
};

vi.stubGlobal('document', { getElementById: () => ({ querySelector: () => null }), createElement });
beforeEach(() => {
  h.events.length = 0;
  h.stored.length = 0;
  h.ready = true;
  h.ad = () => Promise.resolve(true);
  h.closed = 0;
  changed = 0;
  Object.assign(went, { f: null, home: 0, next: 0 });
  freeHook.go = (f) => {
    went.f = f;
    return true;
  };
});

describe('the rally’s page with no run', () => {
  it('has the cash in its head, and right with the stake gone and the stage paid (X03, 8)', async () => {
    const s = make();
    await show(s);
    expect(head.says).toBe('$10,000');
    tap('bet', 1);
    tap('rago');
    await flush();
    await flag(s);
    expect(s.cash).not.toBe(10_000);
    expect(head.says).toBe(money(s.cash));
  });

  it('has the next level, its route and one green button', async () => {
    await show(make(2));
    expect(body.innerHTML).toContain('Level 3');
    expect(greens()).toBe(1);
    expect(body.innerHTML.match(/<li/g)?.length).toBeGreaterThan(8);
  });

  it('goes back through the cleared levels, no further than the next, and takes no stake on them', async () => {
    await show(make(2));
    const [left, right] = body.querySelectorAll('.ralv');
    expect([left.disabled, right.disabled]).toEqual([false, true]);
    expect(has('bet')).toBeGreaterThan(1);
    tap('ralv');
    expect(body.innerHTML).toContain('Level 2');
    expect(has('bet')).toBe(0);
    tap('ralv');
    expect(body.querySelectorAll('.ralv')[0].disabled).toBe(true);
  });

  it('shows a safe only for a level not cleared', () => {
    const s = make(1);
    expect(levelHtml(s, 2, 0).length).toBeGreaterThan(levelHtml(s, 1, 0).length);
    expect(levelHtml(make(LEVELS), LEVELS, 0)).toContain(`Level ${LEVELS}`);
  });

  it('sets off with the stake picked', async () => {
    const s = make();
    await show(s);
    tap('bet', 1);
    const cash = s.cash;
    tap('rago');
    expect(rallyOf(s).run).toMatchObject({ lv: 1, on: true });
    expect(cash - s.cash).toBe(rallyOf(s).run?.stake);
    expect([!!went.f?.rally, h.closed]).toEqual([true, 1]);
    expect(went.f?.rally?.name).toContain('1');
  });

  it('is still there when the race cannot start', async () => {
    const s = make();
    await show(s);
    freeHook.go = () => false;
    tap('rago');
    expect(rallyOf(s).run?.on).toBe(false);
    expect(h.closed).toBe(0);
    expect(greens()).toBe(1);
  });
});

describe('a stage', () => {
  it('goes from the page into the race, back to the page, and on, eight times', async () => {
    const s = make();
    await show(s);
    for (let i = 0; i < 8; i++) {
      if (i) {
        expect([has('ramod'), greens()]).toEqual([3, 0]);
        pickPlain(s);
        expect(greens()).toBe(1);
      }
      tap('rago');
      const stored = h.stored.length;
      await flag(s, 1, 0);
      expect(h.stored.length).toBeGreaterThan(stored);
    }
    expect(rallyOf(s)).toMatchObject({ clear: 1, run: null });
    expect(late.slice(-2)).toEqual([true, true]);
    expect(body.innerHTML).toContain('Level 2');
    expect(greens()).toBe(1);
    back.onclick?.();
    expect(went.home).toBe(1);
    tap('radoneb');
    expect(has('rago')).toBe(1);
  });

  it('is left for the title by the way out of its results', async () => {
    const s = make();
    await show(s);
    tap('rago');
    await flag(s);
    outer.onclick?.({ target: {} });
    expect(went.home).toBe(0);
    outer.onclick?.({ target: outer });
    expect(went.home).toBe(1);
  });

  it('pays nothing when the run is gone, and goes home', async () => {
    const s = make();
    await show(s);
    tap('rago');
    const f = went.f?.rally;
    s.lab.rally = { clear: 0 };
    expect(f?.opts(s).div).toBeTypeOf('number');
    expect(f?.name).toBe('');
    const cash = s.cash;
    f?.done(side(s), world(1), 0);
    expect([went.home, s.cash]).toEqual([1, cash]);
  });

  it('left by the page is ridden again: a word about it, and a slip the second time', async () => {
    const s = make();
    await show(s);
    tap('rago');
    await show(s);
    expect(body.innerHTML).toContain('warn');
    expect(rallyOf(s).run).toMatchObject({ on: false, slips: 2 });
    tap('rago');
    await show(s);
    expect(rallyOf(s).run?.slips).toBe(1);
  });

  it('restarted from the pause menu is the same as left, once a tap', async () => {
    const s = make();
    await show(s);
    tap('rago');
    const f = went.f?.rally;
    f?.opts(s);
    f?.again(side(s));
    f?.again(side(s));
    expect([went.next, rallyOf(s).run?.slips]).toEqual([1, 2]);
    f?.opts(s);
    f?.again(side(s));
    f?.opts(s);
    pageOf();
    f?.again(side(s));
    expect([went.next, went.home, rallyOf(s).run?.slips]).toEqual([2, 1, 0]);
    expect(has('raad')).toBe(1);
  });
});

describe('a run without slips', () => {
  const dried = async (s = make()): Promise<Save> => {
    R.start(s, 1, 0, NOW);
    for (let i = 0; i < 2; i++) {
      const o = R.offerOf(s, []);
      if (o) R.pick(s, o[0]);
      R.setOff(s);
      R.finish(s, { place: 6, falls: 0, pts: 1 });
      const { run } = rallyOf(s);
      if (run) run.slips = 1 - i;
    }
    await show(s);
    return s;
  };

  it('has an ad for one, and goes on after it', async () => {
    const s = await dried();
    expect([greens(), has('raad'), has('raend')]).toEqual([1, 1, 1]);
    expect(h.offers).toBe(1);
    tap('raad');
    await flush();
    expect(rallyOf(s).run).toMatchObject({ slips: 1, ad: true });
    expect(has('ramod')).toBe(3);
  });

  it('stays where it is when the ad did not pay, and ends at a tap', async () => {
    const s = await dried();
    h.ad = () => Promise.reject(new Error('no'));
    tap('raad');
    await flush();
    expect([rallyOf(s).run?.slips, has('raad')]).toEqual([0, 1]);
    tap('raend');
    expect(rallyOf(s).run).toBeNull();
    expect(has('radoneb')).toBe(1);
  });

  it('is over at once with no ad to be had', async () => {
    h.ready = false;
    const s = await dried();
    expect(rallyOf(s).run).toBeNull();
    expect(has('raad')).toBe(0);
  });
});

describe('giving a run up', () => {
  it('takes two taps', async () => {
    const s = make();
    R.start(s, 1, 0, NOW);
    await show(s);
    tap('raquit');
    expect(rallyOf(s).run).not.toBeNull();
    tap('raquit');
    expect(rallyOf(s).run).toBeNull();
  });
});

describe('the pictures of it', () => {
  it('show every mod with its words, numbers and all', () => {
    const s = make();
    R.start(s, 1, 0, NOW);
    const { run } = rallyOf(s);
    if (!run) throw new Error('no run');
    for (let i = 0; i < MODS.length; i++) {
      Object.assign(run, { at: 1, picks: [], offer: [i, (i + 1) % MODS.length, (i + 2) % MODS.length] });
      const html = runHtml(s, run, null, '');
      expect(html).not.toMatch(/undefined|NaN|\{\w+\}/);
      run.picks = [i];
      expect(runHtml(s, run, null, ''), MODS[i].id).not.toMatch(/undefined|NaN|\{\w+\}/);
    }
  });

  it('say what a finished run gave', () => {
    const o = {
      lv: 1,
      won: true,
      first: true,
      stages: 8,
      cash: 9,
      stake: 100,
      back: 180,
      pts: 5000,
      rank: 1,
      iron: 1,
      safe: 1,
    };
    const won = overHtml(o as R.Over, null);
    expect(won).toContain('180');
    expect(won).not.toMatch(/undefined|NaN/);
    expect(overHtml({ ...o, won: false, back: 0, rank: 0, iron: 0, safe: 0 } as R.Over, null)).not.toContain(
      'racrates',
    );
    expect(coreOf(make()).gear).toEqual([]);
  });
});
