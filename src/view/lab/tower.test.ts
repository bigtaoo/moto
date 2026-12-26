// G19: the tower's page and the way from it into a race and back, on as much of a page as they touch: one green button
// at a time, the condition counted on the plate, a floor settled once, and nothing given or taken by one left half way.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Free, freeHook } from '../../free';
import { money } from '../../i18n';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import { type Floor, floorOf, KINDS } from '../../lab/tower/floors';
import { newTally, type Tally } from '../../lab/tower/judge';
import * as R from '../../lab/tower/rules';
import { towerOf } from '../../lab/tower/run';
import { FLOORS } from '../../lab/tower/table';
import { parseSave, type Save } from '../../meta';
import type { SideCtx } from '../../sideRaces';
import type { SimEvent } from '../../sim/types';
import type { World } from '../../sim/world';
import { weekOf } from '../../weekly';
import { createElement, GHead } from './ghead.fake';

const h = vi.hoisted(() => ({ page: null as unknown, closed: 0, stored: [] as string[], paid: [] as unknown[] }));
for (const css of ['tower', 'gear', 'box']) vi.doMock(`../../style.${css}.css`, () => ({}));
vi.mock('../../cues', () => ({ cue: () => {} }));
vi.mock('../../funnel', () => ({ event: () => {} }));
vi.mock('../../platform', () => ({}));
vi.mock('../../raceEnd', () => ({
  raceOver: (s: Save, kind: string, o: object) => {
    h.stored.push(JSON.stringify(s)); // the one write (src/raceStore.test.ts)
    h.paid.push({ kind, ...o });
    return Promise.resolve({});
  },
}));
vi.mock('../../meta', async (real) => ({
  ...(await real<typeof import('../../meta')>()),
  storeSave: (s: Save) => h.stored.push(JSON.stringify(s)),
}));
vi.mock('../thumbs', () => ({ rideThumb: () => '', weaponThumb: () => '' }));
vi.mock('../sceneryLoad', () => ({ loadRoads: () => Promise.resolve() }));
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
vi.mock('../inTurn', () => import('../patch.fake'));
vi.mock('../patch', () => import('../patch.fake'));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../subpage', () => ({ openPage: () => h.page }));

interface Button {
  cls: string[];
  dataset: Record<string, string>;
  text: string;
  disabled: boolean;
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
    this.buttons = [...s.matchAll(/<button class="([^"]*)"([^>]*)>(.*?)<\/button>/gs)].map((m) => ({
      cls: m[1].split(' '),
      dataset: Object.fromEntries([...m[2].matchAll(/data-(\w+)="([^"]*)"/g)].map((d) => [d[1], d[2]])),
      text: m[3],
      disabled: / disabled/.test(m[2]),
      focus: () => {},
    }));
  }
  querySelectorAll(sel: string): Button[] {
    const cls = sel.split('.')[1];
    return this.buttons.filter((b) => b.cls.includes(cls));
  }
  querySelector(sel: string): unknown {
    if (sel === '.torows') return { replaceChildren: () => {} };
    return this.querySelectorAll(sel)[0] ?? null;
  }
}

const { floorHtml, open, overHtml, towerHtml } = await import('./towerPage');
const { ruleOf } = await import('./towerArt');
await Promise.all(['tower', 'gear', 'box', 'core', 'lobby'].map((d) => loadWords(d as 'tower')).concat(loadLate()));

const flush = () => new Promise((r) => setTimeout(r));
const WEEK = weekOf(Date.now());
const make = (tower: object = {}): Save => parseSave(JSON.stringify({ v: 7, races: 40, cash: 10_000, lab: { tower } }));
let body: El;
let back: { onclick?: () => void };
let head: GHead;
let outer: { onclick?: (e: unknown) => void };

function pageOf(): void {
  body = new El();
  back = {};
  head = new GHead();
  const el = {
    classList: { add: () => {} },
    querySelector: (s: string) => (s === '.tower' ? body : s === '.back' ? back : s === '.ghead' ? head : null),
  };
  outer = el as typeof outer;
  h.page = { el, close: () => h.closed++ };
}
async function show(s: Save): Promise<void> {
  pageOf();
  open({
    app: { querySelector: () => null } as unknown as HTMLElement,
    save: s,
    changed: () => {},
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
/** The green button, and the race's part that comes from its own chunk. */
const ride = async (): Promise<void> => {
  tap('togo');
  await vi.dynamicImportSettled();
  await flush();
};
const has = (cls: string): number => body.querySelectorAll(`.${cls}`).length;
const window = (no: number): void =>
  tap(
    'towin',
    body.querySelectorAll('.towin').findIndex((b) => b.dataset.no === String(no)),
  );

/** The director's side of a race: what it was given, and what became of it. */
const went = { f: null as Free | null, home: 0, next: 0 };
const side = (save: Save): SideCtx =>
  ({ save, shown: () => {}, home: () => went.home++, next: () => went.next++ }) as unknown as SideCtx;
const world = (place: number): World => ({ player: { id: 0, weapon: 'bat', place } }) as unknown as World;
const race = () => {
  const f = went.f?.rally;
  if (!f) throw new Error('no race');
  return f;
};
/** What clears a floor of any kind at the first place. */
const all: object[] = [
  { type: 'throw', rider: 0, to: 2 },
  { type: 'patrolWarn' },
  { type: 'boss' },
  { type: 'combo', n: 9 },
  ...Array.from({ length: 9 }, () => [
    { type: 'hit', from: 0, to: 2, ko: true },
    { type: 'shove', from: 0 },
    { type: 'nearMiss' },
    { type: 'jump', rider: 0 },
  ]).flat(),
];
async function flag(s: Save, events: object[], place = 1): Promise<void> {
  const f = race();
  f.opts(s);
  for (const e of events) f.note?.(e as SimEvent, world(place));
  pageOf();
  f.done(side(s), world(place), 0);
  await flush();
}

vi.stubGlobal('document', { getElementById: () => ({ querySelector: () => null }), createElement });
beforeEach(() => {
  h.stored.length = 0;
  h.paid.length = 0;
  h.closed = 0;
  Object.assign(went, { f: null, home: 0, next: 0 });
  freeHook.go = (f) => {
    went.f = f;
    return true;
  };
});

describe('the tower’s page', () => {
  it('has the cash in its head, before a floor and after it (X03, 8)', async () => {
    const s = make();
    await show(s);
    expect(head.says).toBe('$10,000');
    await ride();
    await flag(s, all);
    expect(s.cash).toBeGreaterThan(10_000);
    expect(head.says).toBe(money(s.cash));
  });

  it('has the next floor, its three stars, ten windows and one green button', async () => {
    await show(make({ s: '137' }));
    expect(body.innerHTML).toContain('Floor 4');
    expect(body.innerHTML).toContain(ruleOf(floorOf(4)));
    expect([has('primary'), has('towin')]).toEqual([1, 10]);
    expect(body.innerHTML.match(/<li/g)).toHaveLength(3);
  });

  it('looks at any window, and rides only what is cleared or next', async () => {
    await show(make({ s: '137' }));
    window(5);
    expect(body.innerHTML).toContain('Floor 5');
    expect(has('primary')).toBe(0);
    window(2);
    expect(has('primary')).toBe(1);
    tap('tolift', 1);
    expect(has('towin')).toBe(10);
    window(20);
    expect(body.innerHTML).toContain('Floor 20');
  });

  it('goes up to floor 200, and to the week’s ten only from the top', async () => {
    await show(make({ s: '1'.repeat(199) }));
    expect(body.querySelectorAll('.tolift').map((b) => b.disabled)).toEqual([false, true]);
    await show(make({ s: '1'.repeat(200), wk: { w: WEEK, n: 2 } }));
    expect(
      body
        .querySelectorAll('.towin')
        .map((b) => Number(b.dataset.no))
        .sort((a, b) => a - b)[0],
    ).toBe(201);
    expect(has('primary')).toBe(1);
    await show(make({ s: '1'.repeat(200), wk: { w: WEEK, n: 10 } }));
    expect(has('primary')).toBe(0);
  });

  it('is still there when the race cannot start', async () => {
    await show(make());
    freeHook.go = () => false;
    await ride();
    expect([h.closed, has('primary')]).toEqual([0, 1]);
  });

  it('left while the race’s part was coming starts no race', async () => {
    await show(make());
    tap('togo');
    Object.assign(outer, { isConnected: false });
    await flush();
    expect([went.f, h.closed]).toEqual([null, 0]);
  });
});

describe('a floor', () => {
  it('counts its condition on the plate, and is cleared, paid and stored once', async () => {
    const s = make();
    await show(s);
    await ride();
    const f = race();
    expect(f.rule).toBe(ruleOf(floorOf(1)));
    expect(f.name).toContain('Floor 1');
    const cash = s.cash;
    await flag(s, all);
    expect(towerOf(s).s).toBe('7');
    expect(s.cash).toBeGreaterThan(cash);
    expect(h.stored).toHaveLength(1);
    expect(h.paid).toEqual([expect.objectContaining({ kind: 'tower', share: 0.4, falls: 0 })]);
    const after = s.cash;
    f.done(side(s), world(1), 0);
    expect([s.cash, h.stored.length, went.home]).toEqual([after, 1, 1]);
    // on to the next floor's page by the one green button
    expect([has('primary'), has('toon')]).toEqual([1, 1]);
    tap('toon');
    expect(body.innerHTML).toContain('Floor 2');
    expect(has('togo')).toBe(1);
    back.onclick?.();
    expect(went.home).toBe(2);
  });

  it('says so when a count has moved, and not otherwise', async () => {
    const no = Array.from({ length: 20 }, (_, i) => i + 1).find((n) => floorOf(n).kind === 'down') as number;
    const s = make({ s: '1'.repeat(no - 1) });
    await show(s);
    await ride();
    const f = race();
    expect(f.note?.({ type: 'boss' } as unknown as SimEvent, world(1))).toBe(false);
    f.opts(s);
    const { want } = floorOf(no);
    expect(f.name).toContain(`0/${want}`);
    expect(f.note?.({ type: 'nearMiss' } as unknown as SimEvent, world(1))).toBe(false);
    expect(f.note?.({ type: 'hit', from: 0, to: 1, ko: true } as unknown as SimEvent, world(1))).toBe(true);
    expect(f.name).toContain(`1/${want}`);
  });

  it('not cleared is ridden again at once', async () => {
    const s = make();
    await show(s);
    await ride();
    await flag(s, [], 8);
    expect(towerOf(s).s).toBe('');
    expect(late.slice(-2)).toEqual([false, true]);
    expect([has('primary'), has('togo')]).toEqual([1, 1]);
    went.f = null;
    await ride();
    expect(went.f).not.toBeNull();
  });

  it('left half way or restarted gives and takes nothing', async () => {
    const s = make({ s: '1' });
    await show(s);
    const was = JSON.stringify(s);
    await ride();
    const f = race();
    f.again(side(s));
    expect(went.next).toBe(0); // it has not begun
    f.opts(s);
    for (const e of all) f.note?.(e as SimEvent, world(1));
    f.again(side(s));
    expect(went.next).toBe(1);
    f.opts(s);
    expect(JSON.stringify(s)).toBe(was);
    expect(h.stored).toEqual([]);
    await show(s);
    expect(body.innerHTML).toContain('Floor 2');
  });

  it('is left for the title by the dark around its results', async () => {
    const s = make();
    await show(s);
    await ride();
    await flag(s, all);
    outer.onclick?.({ target: {} });
    expect(went.home).toBe(0);
    outer.onclick?.({ target: outer });
    expect(went.home).toBe(1);
  });
});

describe('the pictures of it', () => {
  const clean = (html: string): void => expect(html).not.toMatch(/undefined|NaN|\{\w+\}/);

  it('have words for every condition, before and after', () => {
    for (const kind of [...KINDS, 'boss'] as Floor['kind'][]) {
      const no = Array.from({ length: FLOORS }, (_, i) => i + 1).find((n) => floorOf(n).kind === kind) as number;
      const s = make({ s: '1'.repeat(no - 1) });
      clean(floorHtml(s, no, WEEK));
      clean(towerHtml(s, Math.floor((no - 1) / 10), no, WEEK));
      const tally: Tally = {
        ...newTally(),
        kos: 9,
        shoves: 9,
        bats: 9,
        cones: 9,
        near: 9,
        jumps: 9,
        chain: 9,
        warned: 1,
        boss: 1,
      };
      const won = R.finish(s, { no, week: WEEK, tally, place: 1 });
      if (!won) throw new Error(`floor ${no}`);
      expect(won.v.stars, kind).toBe(7);
      clean(overHtml(won, no + 1));
      const lost = R.finish(s, { no, week: WEEK, tally: { ...newTally(), falls: 4 }, place: 8 });
      if (!lost) throw new Error(`floor ${no}`);
      clean(overHtml(lost, no + 1));
    }
  });

  it('have the week’s ten, and what is after them', () => {
    const s = make({ s: '7'.repeat(200), got: 24, wk: { w: WEEK, n: 9 } });
    clean(floorHtml(s, 210, WEEK));
    clean(towerHtml(s, 20, 210, WEEK));
    towerOf(s).wk.n = 10;
    expect(floorHtml(s, 205, WEEK)).toContain('toover');
  });
});
