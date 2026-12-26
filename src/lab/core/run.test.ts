// G01: the shells, a race settled by the departments in order, and a page opened by a tap -- each also with
// a chunk that does not come and a department that throws.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import type { World } from '../../sim/world';
import type { Finish, Host, Rules, Shell } from './dept';

const h = vi.hoisted(() => ({ saved: 0, events: [] as string[], pages: [] as [string, () => boolean][] }));
vi.mock('../../meta', async (orig) => ({
  ...(await orig<typeof import('../../meta')>()),
  storeSave: () => h.saved++,
}));
vi.mock('../../funnel', () => ({
  event: (name: string) => h.events.push(name),
  onLeave: () => {},
  currentScreen: () => '', // errorReport's 20 s boot timer asks, when a busy machine takes that long over this file
}));
vi.mock('./pages', () => ({ setPage: (name: string, up: () => boolean) => h.pages.push([name, up]) }));

const { Lab, shareOf } = await import('./run');
const { openDept, readyLab, waitNote } = await import('./open');
const { SHELLS } = await import('./registry');
const { doorsOf } = await import('./doors');
const { hasPart, part } = await import('./state');
const { give } = await import('./wallet');
const { cold, onLazyFail } = await import('../../lazy');

/** The one thing a page looks for in the screen behind it: the cash on a results card. */
const cashline = { textContent: '' };
/** The pages laid over it: what `getElementsByClassName` finds, live. */
const pages: unknown[] = [];
const app = { querySelector: () => cashline, getElementsByClassName: () => pages } as unknown as HTMLElement;
const old = (played: number): Save => parseSave(JSON.stringify({ v: 7, races: 99, played, lab: { core: { played } } }));
const make = (id: Shell['id'], rules: Rules, more: Partial<Shell> = {}): Shell => ({
  id,
  rules: () => Promise.resolve({ rules }),
  ...more,
});
const race = { w: null, falls: 2, paid: 300, place: 3 };
const gone = () => Promise.reject(new Error('offline'));

let failed: [string, boolean][] = [];
beforeEach(() => {
  h.saved = 0;
  cold.clear();
  h.events.length = 0;
  h.pages.length = 0;
  pages.length = 0;
  failed = [];
  onLazyFail((what, loud) => failed.push([what, loud]));
});

describe('the registry', () => {
  it('holds every directory of src/lab once, in the order the plan fixed', () => {
    const ids = SHELLS.map((s) => s.id);
    expect(ids.join(' ')).toBe(
      'core lobby archive box mods research sponsor licence gear rally crew trophy market train tower league hunt',
    );
    const dirs = readdirSync(join(__dirname, '..'), { withFileTypes: true }).filter((d) => d.isDirectory());
    expect([...ids].sort()).toEqual(dirs.map((d) => d.name).sort());
  });

  it('has something behind each shell', () => {
    for (const s of SHELLS) expect(s.rules ?? s.page ?? s.row, s.id).toBeTypeOf('function');
  });

  it('gets what each shell promises from its chunks', async () => {
    for (const s of SHELLS) {
      if (s.rules) expect((await s.rules()).rules, s.id).toBeTypeOf('object');
      if (s.page) expect((await s.page()).open, s.id).toBeTypeOf('function');
      if (s.row) expect((await s.row()).row, s.id).toBeTypeOf('function');
      if (s.sign) expect((await s.sign()).sign, s.id).toBeTypeOf('function');
    }
  });
});

describe('settling', () => {
  it('does nothing at all with no department in the list', async () => {
    const s = old(9);
    const before = JSON.stringify(s);
    expect(await new Lab([]).settle(s, 'cup', race, 1)).toBeNull();
    expect([JSON.stringify(s), h.saved, h.events, failed]).toEqual([before, 0, [], []]);
  });

  it('says nothing with only the shared part built, which has a place on the card once another is', async () => {
    const core: Shell = { id: 'core', row: () => gone() };
    expect(await new Lab([core]).settle(old(9), 'cup', race, 1)).toBeNull();
    const lab = new Lab([core, make('box', { settle: () => 'ok' })]);
    expect([lab.any, lab.whole]).toEqual([true, false]);
    expect((await lab.settle(old(9), 'cup', race, 1))?.notes).toMatchObject([
      { shell: { id: 'core' }, note: undefined },
      { shell: { id: 'box' }, note: 'ok' },
    ]);
    expect(lab.whole).toBe(true);
  });

  it('asks the departments in registry order, and leaves the storing to who asked', async () => {
    const order: string[] = [];
    const say = (id: Shell['id']) =>
      make(id, {
        settle: (s, f) => {
          order.push(id);
          give(s, { cash: f.paid * f.share }, id);
          return `${id} ${f.kind} ${f.place} ${f.falls} ${f.now}`;
        },
      });
    const s = old(0);
    s.cash = 0;
    const end = await new Lab([say('archive'), say('box'), make('mods', {})]).settle(s, 'free', race, 77);
    expect(order).toEqual(['archive', 'box']);
    expect(end?.notes.map((n) => n.note)).toEqual(['archive free 3 2 77', 'box free 3 2 77', undefined]);
    expect([s.cash, h.saved, h.events]).toEqual([300, 0, ['wallet', 'wallet']]);
    end?.changed();
    expect(h.saved).toBe(1);
  });

  it('counts a cup race whole and the others half, unless the mode says', async () => {
    expect([shareOf('cup'), shareOf('online'), shareOf('launch')]).toEqual([1, 0.5, 0.1]);
    const lab = new Lab([make('archive', { settle: (_s, f) => [f.share, f.place] })]);
    const w = { player: { place: 5 } } as unknown as World;
    const note = async (kind: 'cup' | 'tower', e: object) =>
      (await lab.settle(old(0), kind, { ...race, ...e }, 1))?.notes[0].note;
    expect(await note('cup', {})).toEqual([1, 3]);
    expect(await note('tower', { share: 1.5 })).toEqual([1.5, 3]);
    expect((await lab.settle(old(0), 'cup', { w, falls: 0, paid: 0 }, 1))?.notes[0].note).toEqual([1, 5]);
    expect((await lab.settle(old(0), 'launch', { w: null, falls: 0, paid: 0 }, 1))?.notes[0].note).toEqual([0.1, 0]);
  });

  it('pays for the races run before the lab once, whenever a department is first there', async () => {
    const paid: number[] = [];
    const first = (s: Parameters<NonNullable<Rules['first']>>[0], races: number) => {
      paid.push(races);
      part(s as Save, 'box').got = races;
    };
    const s = old(120);
    await new Lab([make('box', { first })]).settle(s, 'cup', race, 1);
    await new Lab([make('box', { first })]).settle(s, 'cup', race, 2);
    const back = parseSave(JSON.stringify(s));
    expect(new Lab([make('box', { first })]).enter(back, 3)).toBe(false);
    expect([paid, back.lab.box]).toEqual([[120], { got: 120 }]);
  });

  it('goes on without a department that throws, reports it, and does not pay it twice', async () => {
    const errs: unknown[] = [];
    let n = 0;
    const lab = new Lab(
      [
        make('archive', {
          first: () => {
            n++;
            throw new Error('first');
          },
          settle: () => {
            throw new Error('settle');
          },
          add: () => {
            throw new Error('add');
          },
        }),
        make('box', { settle: () => 'ok', add: () => ({ attack: 5 }), dot: () => 2 }),
      ],
      (e) => errs.push((e as Error).message),
    );
    const s = old(3);
    for (const now of [1, 2]) expect((await lab.settle(s, 'cup', race, now))?.notes[1].note).toBe('ok');
    expect([n, errs]).toEqual([1, ['first', 'add', 'settle', 'add', 'settle']]);
    expect(lab.adds(s, 1)).toEqual([{ id: 'box', add: { attack: 5 } }]);
    expect([lab.dot(s, 'box', 1), lab.dot(s, 'archive', 1), lab.dot(s, 'rally', 1)]).toEqual([2, 0, 0]);
  });

  it('goes on without a chunk that does not come, and asks for it again at the next race', async () => {
    let up = false;
    const rules: Rules = { settle: () => 'here' };
    const lab = new Lab([
      make('archive', {}, { rules: () => (up ? Promise.resolve({ rules }) : gone()) }),
      make('box', { settle: () => 'ok' }),
    ]);
    const heard = async () => (await lab.settle(old(0), 'cup', race, 1))?.notes.map((n) => n.note);
    expect(await heard()).toEqual(['ok']);
    expect(failed).toEqual([['labRules', false]]); // reported, nothing said to the player
    expect(cold.has('labRules')).toBe(true); // left alone for a second by whoever only wants a mark (src/lazy.ts)
    up = true;
    expect(await heard()).toEqual(['here', 'ok']); // X02: but a race's pay is not one to sit out a rest
  });

  // X02: what a race did not pay for want of the rules is said, and never made up for behind the card
  it('marks a race an open department had no rules for, and the rules that come late pay only the next', async () => {
    let up = false;
    const settle = vi.fn((s: unknown) => give(s as Save, { cash: 10 }, 'box'));
    const first = vi.fn((s: unknown) => give(s as Save, { cash: 500 }, 'box'));
    const lab = new Lab([
      make('box', { settle, first }, { rules: () => (up ? Promise.resolve({ rules: { settle, first } }) : gone()) }),
      make('mods', {}),
    ]);
    const s = old(3);
    s.cash = 0;
    const cut = await lab.settle(s, 'daily', race, 1);
    expect([cut?.base, s.cash, hasPart(s, 'box')]).toEqual([true, 0, false]);
    up = true;
    await lab.preload(true);
    expect([lab.whole, s.cash, settle.mock.calls.length]).toEqual([true, 0, 0]);
    for (const cash of [510, 520]) {
      const e = await lab.settle(s, 'daily', race, 1);
      expect([e?.base, s.cash]).toEqual([undefined, cash]); // the first pay is still owed, and paid once
    }
  });

  // X02: races 2 and 3 settle in the bay only, so the others' rules are neither here nor there
  it('is not short of a department that is still shut', async () => {
    const lab = new Lab([make('box', { settle: () => 'ok' }), make('archive', {}, { rules: gone })]);
    const s = old(0);
    for (const [races, base] of [
      [2, undefined],
      [4, true],
    ] as const) {
      s.races = races;
      expect((await lab.settle(s, 'cup', race, 1))?.base).toBe(base);
    }
  });

  it('pays the bonus on race cash the departments add up to, as it stood when the race was run', async () => {
    const seen: number[][] = [];
    const settle = (_s: unknown, f: Finish) => void seen.push([f.paid, f.extra, f.data]);
    let up = 100;
    const lab = new Lab([
      make('box', { settle: (s, f) => (settle(s, f), (up = 900)), add: () => ({ cash: up, data: 50 }) }),
      make('mods', { settle, add: () => ({ cash: 55, data: 20, idle: 2, boxCards: 1 }) }),
    ]);
    const s = old(3);
    s.cash = 0;
    await lab.settle(s, 'cup', race, 1);
    expect([s.cash, seen]).toEqual([
      46,
      [
        [300, 46, 70],
        [300, 46, 70],
      ],
    ]);
    expect(lab.sum(s, 1)).toMatchObject({ cash: 955, idle: 2, boxCards: 1 });
  });

  it('asks for the rules once, however many ask, and a tap does not sit out the rest after a failure (§3.3.216)', async () => {
    let up = false;
    const rules = vi.fn(() => (up ? Promise.resolve({ rules: {} }) : gone()));
    const lab = new Lab([make('archive', {}, { rules }), make('box', {})]);
    await Promise.all([lab.preload(), lab.preload(), lab.preload(true)]);
    expect([rules.mock.calls.length, lab.has('box'), lab.has('archive'), failed.length]).toEqual([2, true, false, 1]);
    up = true;
    await lab.preload();
    expect([rules.mock.calls.length, lab.whole]).toEqual([2, false]);
    await lab.preload(true);
    expect([rules.mock.calls.length, lab.whole]).toEqual([3, true]);
  });

  it('collects what can be bought next with whose it is', async () => {
    const step = { key: 'k', name: () => 'K', cost: { cash: 5 }, add: {}, open: true };
    const lab = new Lab([make('box', {}), make('mods', { next: () => [step] })]);
    await lab.preload();
    expect(lab.steps(old(0), 1)).toEqual([{ id: 'mods', step }]);
  });
});

describe('the lobby', () => {
  it('has the rules in and the first pays made before it draws, and stores the save only for those', async () => {
    const first = vi.fn();
    const lab = new Lab([make('box', { first })]);
    const s = old(8);
    expect(await readyLab(s, lab)).toBe(lab);
    expect([lab.whole, first.mock.calls.length, h.saved]).toEqual([true, 1, 1]);
    await readyLab(s, lab);
    expect([first.mock.calls.length, h.saved]).toEqual([1, 1]);
  });

  it('marks the way in as the plates in it are marked: a ring for a new door, a dot behind a known one', async () => {
    let n = 0;
    const page = () => Promise.resolve({ open: () => {} });
    const lab = new Lab([
      make('box', { dot: () => n }, { page }),
      make('hunt', { dot: () => 5 }, { page }), // from race 60
    ]);
    const s = old(8);
    s.races = 8;
    expect(await lab.waiting(s, 1)).toEqual(['fresh']);
    n = 2; // the plate has its ring and no dot yet, and so has the way in
    expect(await lab.waiting(s, 1)).toEqual(['fresh']);
    doorsOf(s).seen.push('box');
    expect(await lab.waiting(s, 1)).toEqual(['has']);
    expect([lab.dot(s, 'box', 1), lab.dot(s, 'hunt', 1)]).toEqual([2, 0]);
    n = 0;
    expect(await lab.waiting(s, 1)).toEqual([]);
  });

  it('looks for the marks without making a part of the save: the first pay is still to come (§3.3.217)', async () => {
    const first = vi.fn();
    const dot = (s: Save): number => (part(s, 'box').n as number) ?? 1;
    const lab = new Lab([make('box', { first, dot }, { page: () => Promise.resolve({ open: () => undefined }) })]);
    const s = old(8);
    s.races = 8;
    expect(await lab.waiting(s, 1)).toEqual(['fresh']);
    expect([hasPart(s, 'box'), hasPart(s, 'lobby')]).toEqual([false, false]);
    expect([lab.enter(s, 1), first.mock.calls.length]).toEqual([true, 1]);
  });

  it('stores the save before it draws what a department changed', () => {
    let at = -1;
    new Lab([make('box', {})]).stored(old(8), () => (at = h.saved));
    expect(at).toBe(1);
  });
});

describe('a page', () => {
  it('opens with its rules in and the first pay made, and stores what it changes', async () => {
    let host: Host | null = null;
    const redraw = vi.fn();
    const first = vi.fn();
    const lab = new Lab([make('box', { first }, { page: () => Promise.resolve({ open: (x) => (host = x) }) })]);
    const s = old(8);
    s.cash = 1200;
    expect(await openDept('box', s, app, redraw, lab)).toBe(true);
    expect([first.mock.calls[0][1], h.saved]).toEqual([8, 1]);
    (host as unknown as Host).changed();
    // drawn once for the plate's ring that went, and once for the change
    expect([h.saved, redraw.mock.calls.length, cashline.textContent]).toEqual([2, 2, '$1,200']);
  });

  it('puts the sign in front the first time only, and says which it was', async () => {
    const open = vi.fn();
    const sign = vi.fn((_app: HTMLElement, _id: string, enter: () => void) => enter());
    const lab = new Lab([
      make('lobby', {}, { sign: () => Promise.resolve({ sign }) }),
      make('box', {}, { page: () => Promise.resolve({ open }) }),
    ]);
    const s = old(8);
    await openDept('box', s, app, undefined, lab);
    await openDept('box', parseSave(JSON.stringify(s)), app, undefined, lab);
    expect([sign.mock.calls.length, open.mock.calls.length]).toEqual([1, 2]);
    expect(h.events).toEqual(['lab_open', 'lab_open']);
  });

  it('is the screen the player is on until as many pages are up as before it (§3.3.209)', async () => {
    pages.push('the lobby');
    const lab = new Lab([make('box', {}, { page: () => Promise.resolve({ open: () => pages.push('the box') }) })]);
    await openDept('box', old(8), app, undefined, lab);
    const [[name, up]] = h.pages;
    expect([name, up()]).toEqual(['lab_box', true]);
    pages.push('a sheet over it');
    expect(up()).toBe(true);
    pages.length = 2;
    expect(up()).toBe(true);
    pages.length = 1; // however it went: its Back, the backdrop, or the race it started
    expect(up()).toBe(false);
  });

  it('asks for the sign with the page, not after it (§3.3.216)', async () => {
    let page = (_: { open: () => void }) => {};
    const sign = vi.fn(() => Promise.resolve({ sign: (_a: HTMLElement, _i: string, enter: () => void) => enter() }));
    const lab = new Lab([make('lobby', {}, { sign }), make('box', {}, { page: () => new Promise((r) => (page = r)) })]);
    const s = old(8);
    const up = openDept('box', s, app, undefined, lab);
    await new Promise((r) => setTimeout(r)); // the tap's own task first (X06)
    expect([sign.mock.calls.length, Object.keys(s.lab)]).toEqual([1, ['core']]);
    page({ open: () => {} });
    expect(await up).toBe(true);
  });

  it('opens without its sign when that does not come', async () => {
    const open = vi.fn();
    const page = () => Promise.resolve({ open });
    const lab = new Lab([make('lobby', {}, { sign: gone }), make('box', {}, { page })]);
    expect(await openDept('box', old(8), app, undefined, lab)).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('of a department that is not open to this save stays shut, and nothing is settled for it', async () => {
    const open = vi.fn();
    const settle = vi.fn(() => 1);
    const lab = new Lab([make('hunt', { settle }, { page: () => Promise.resolve({ open }) })]);
    const s = old(8);
    s.races = 59;
    expect(await openDept('hunt', s, app, undefined, lab)).toBe(false);
    await lab.settle(s, 'cup', race, 1);
    expect([open.mock.calls.length, settle.mock.calls.length, lab.doors(s, 1)]).toEqual([0, 0, []]);
    s.races = 60;
    expect(await openDept('hunt', s, app, undefined, lab)).toBe(true);
  });

  it('that is not built does not open, and says nothing', async () => {
    expect(await openDept('box', old(0), app, undefined, new Lab([]))).toBe(false);
    expect(failed).toEqual([]);
  });

  it('whose chunk does not come tells the player, and the same tap works once it does', async () => {
    let up = { page: false, rules: true };
    const open = vi.fn();
    const lab = new Lab([
      make(
        'box',
        {},
        {
          page: () => (up.page ? Promise.resolve({ open }) : gone()),
          rules: () => (up.rules ? Promise.resolve({ rules: {} }) : gone()),
        },
      ),
    ]);
    const s = old(5);
    expect(await openDept('box', s, app, undefined, lab)).toBe(false);
    expect(failed).toEqual([['lab.box.page', true]]);
    up = { page: true, rules: true };
    expect(await openDept('box', s, app, undefined, lab)).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
  });

  // X02: a slow page was a dark plate that said nothing for eight seconds
  it('says that it is waiting while it is, and takes it back with the page, but not over a failure', async () => {
    vi.useFakeTimers();
    const said: string[] = [];
    const [say, off] = [waitNote.say, waitNote.off];
    waitNote.say = () => void said.push('wait');
    waitNote.off = () => void said.push('off');
    let page = (_: { open: () => void }) => {};
    const lab = new Lab([make('box', {}, { page: () => new Promise((r) => (page = r)) })]);
    const quick = openDept('box', old(8), app, undefined, lab);
    await vi.advanceTimersByTimeAsync(300);
    page({ open: () => {} });
    await vi.advanceTimersByTimeAsync(50); // X06: the page is opened in several tasks
    expect([await quick, said]).toEqual([true, []]); // too quick to be noticed
    const slow = openDept('box', old(8), app, undefined, lab);
    await vi.advanceTimersByTimeAsync(500);
    expect(said).toEqual(['wait']);
    page({ open: () => {} });
    await vi.advanceTimersByTimeAsync(50);
    expect([await slow, said]).toEqual([true, ['wait', 'off']]);
    said.length = 0;
    const hung = openDept('box', old(8), app, undefined, lab);
    await vi.advanceTimersByTimeAsync(9000);
    expect([await hung, said, failed.length]).toEqual([false, ['wait', 'wait'], 1]);
    [waitNote.say, waitNote.off] = [say, off];
    vi.useRealTimers();
  });

  it('does not open without its rules', async () => {
    const open = vi.fn();
    const lab = new Lab([make('box', {}, { page: () => Promise.resolve({ open }), rules: gone })]);
    expect(await openDept('box', old(5), app, undefined, lab)).toBe(false);
    expect(failed[failed.length - 1]).toEqual(['lab.box.page', true]);
    expect([open.mock.calls.length, h.saved]).toEqual([0, 0]);
  });
});
