// G20: the league's page, the way from it into a race and back, and the results card's line: one green button at
// a time, the board around the player, and in every language the word that the others are AI dummies.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { primeClock, resetClock } from '../../clock';
import { type Free, freeHook } from '../../free';
import { money } from '../../i18n';
import { loadWords } from '../../i18n/lab';
import { loadLate, tl } from '../../i18n/late';
import type { RowCtx } from '../../lab/core/dept';
import { leagueOf } from '../../lab/league/state';
import { GROUPS } from '../../lab/league/table';
import { parseSave, type Save } from '../../meta';
import type { SideCtx } from '../../sideRaces';
import type { World } from '../../sim/world';
import { weekOf } from '../../weekly';
import { createElement, GHead } from './ghead.fake';

const h = vi.hoisted(() => ({ page: null as unknown, closed: 0, lobby: 0, stored: 0, cues: 0, rows: {} as unknown }));
for (const css of ['league', 'leaguerow', 'gear', 'box']) vi.doMock(`../../style.${css}.css`, () => ({}));
vi.mock('../../cues', () => ({ cue: () => h.cues++ }));
vi.mock('../../funnel', () => ({ event: () => {} }));
vi.mock('../../raceEnd', () => ({ raceOver: () => (h.stored++, Promise.resolve(h.rows)) }));
vi.mock('../../dailyDay', () => ({ dailyScore: () => ({ total: 1000 }) }));
vi.mock('../../meta', async (real) => ({
  ...(await real<typeof import('../../meta')>()),
  storeSave: () => h.stored++,
}));
vi.mock('../lookArt', () => ({ lookName: () => 'Paint', swatch: (i: number) => `<i class="sw${i}"></i>` }));
vi.mock('../sceneryLoad', () => ({ loadRoads: () => Promise.resolve() }));
vi.mock('./lobbyPage', () => ({ closeLobby: () => h.lobby++ }));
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
  disabled: boolean;
  onclick?: () => unknown;
  focus(): void;
}
/** An element whose buttons are read out of its own HTML. */
class El {
  buttons: Button[] = [];
  rows = 0;
  private html = '';
  get innerHTML(): string {
    return this.html;
  }
  set innerHTML(s: string) {
    this.html = s;
    this.buttons = [...s.matchAll(/<button class="([^"]*)"/g)].map((m) => ({
      cls: m[1].split(' '),
      disabled: false,
      focus: () => {},
    }));
  }
  querySelector(sel: string): unknown {
    if (sel === '.lgrows') return { replaceChildren: () => this.rows++ };
    return this.buttons.find((b) => b.cls.includes(sel.slice(1))) ?? null;
  }
}

const { open } = await import('./leaguePage');
const { row } = await import('./leagueRow');
await Promise.all(['league', 'gear', 'box', 'core', 'lobby'].map((d) => loadWords(d as 'league')).concat(loadLate()));

vi.stubGlobal('document', { createElement });
const flush = () => new Promise((r) => setTimeout(r));
const W = weekOf(Date.now());
const make = (league: object = {}): Save => parseSave(JSON.stringify({ v: 7, races: 60, cash: 1000, lab: { league } }));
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
    querySelector: (s: string) => (s === '.lgpage' ? body : s === '.back' ? back : s === '.ghead' ? head : null),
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
const button = (cls: string): Button => {
  const b = body.buttons.find((x) => x.cls.includes(cls));
  if (!b) throw new Error(`no ${cls} in ${body.innerHTML}`);
  return b;
};
const greens = (): number => body.buttons.filter((b) => b.cls.includes('primary')).length;
const lines = (): number => body.innerHTML.split('lgboard')[1].split('</ol>')[0].split('<li').length - 1;

const went = { f: null as Free | null, home: 0, next: 0 };
const side = (save: Save): SideCtx =>
  ({ save, shown: () => {}, home: () => went.home++, next: () => went.next++ }) as unknown as SideCtx;
const world = (place: number): World => ({ player: { place }, divIndex: 0 }) as unknown as World;
async function flag(s: Save, place = 1): Promise<void> {
  const f = went.f?.rally;
  if (!f) throw new Error('no race');
  pageOf();
  f.done(side(s), world(place), 0);
  await flush();
}

beforeEach(() => {
  Object.assign(h, { closed: 0, lobby: 0, stored: 0, cues: 0, rows: {} });
  changed = 0;
  Object.assign(went, { f: null, home: 0, next: 0 });
  freeHook.go = (f) => {
    went.f = f;
    return true;
  };
});

describe('the league’s page', () => {
  it('has the cash in its head, before a race and after it (X03, 8)', async () => {
    const s = make();
    await show(s);
    expect(head.says).toBe('$1,000');
    button('lggo').onclick?.();
    await vi.dynamicImportSettled();
    await flush();
    await flag(s);
    expect(s.cash).toBeGreaterThan(1000);
    expect(head.says).toBe(money(s.cash));
  });

  it('says why the week does not turn while the clock is held, and nothing of it otherwise (X04)', async () => {
    await show(make());
    expect(body.innerHTML).not.toContain(tl('dayHeldWhy'));
    primeClock(Math.floor(Date.now() / 86_400_000) - 2, 0);
    await show(make());
    expect(body.innerHTML).toContain(tl('dayHeldWhy'));
    resetClock();
  });

  it('has the group, one green button, the lines around the player, and all twenty when asked', async () => {
    await show(make());
    expect(body.innerHTML).toContain('Cardboard group');
    expect(body.innerHTML).toContain('No race yet this week');
    expect(greens()).toBe(1);
    expect(lines()).toBe(7);
    button('lgall').onclick?.();
    expect(lines()).toBe(20);
    expect(greens()).toBe(1);
  });

  it('says who goes down only where somebody does', async () => {
    for (const [g, down] of [
      [2, false],
      [3, true],
    ] as const) {
      await show(make({ w: W, g, top: [5000], n: 1 }));
      expect(body.innerHTML.includes('go down a group')).toBe(down);
    }
  });

  it('shows last week’s result once', async () => {
    const s = make({ w: W - 1, g: 0, top: [900_000], n: 1 });
    await show(s);
    expect(body.innerHTML).toContain('lglast rose');
    expect(body.innerHTML).toContain('Tape group');
    expect([changed, h.cues]).toEqual([1, 1]);
    await show(s);
    expect(body.innerHTML).not.toContain('lglast');
    expect(changed).toBe(1);
  });

  it('tells a week that went down, and one that stayed', async () => {
    await show(make({ w: W - 1, g: 4, top: [1], n: 1 }));
    expect(body.innerHTML).toContain('Down to: Rubber group');
    await show(make({ w: W - 1, g: 0, top: [1], n: 1 }));
    expect(body.innerHTML).toContain('You stay in your group');
    expect(h.cues).toBe(0);
  });
});

describe('a race', () => {
  it('goes from the page into the race, back to the page with the result, and on', async () => {
    const s = make();
    await show(s);
    const go = button('lggo');
    await go.onclick?.();
    expect([h.closed, h.lobby, go.disabled]).toEqual([1, 1, true]);
    expect(went.f?.rally?.name).toBe('League · race 1');
    expect(went.f?.rally?.opts(s).rivalBuild).toHaveLength(7);
    const cash = s.cash;
    await flag(s);
    expect(leagueOf(s)).toMatchObject({ n: 1, top: [1000] });
    expect(s.cash).toBeGreaterThan(cash);
    expect([h.stored, body.rows]).toEqual([1, 1]);
    expect(body.innerHTML).toContain('lgdone ok');
    expect(late.slice(-2)).toEqual([false, true]);
    expect(body.innerHTML).toContain('Ride race 2');
    // the rows stay when the board is opened
    button('lgall').onclick?.();
    expect(body.rows).toBe(2);
    expect(went.home).toBe(0);
    back.onclick?.();
    expect(went.home).toBe(1);
  });

  it('that is not among the best ten says so', async () => {
    const s = make({ w: W, g: 0, top: Array(10).fill(2000), n: 10 });
    h.rows = null;
    await show(s);
    await button('lggo').onclick?.();
    await flag(s);
    expect(body.innerHTML).toContain('Not among your best ten');
    expect(body.rows).toBe(0);
    outer.onclick?.({ target: {} });
    expect(went.home).toBe(0);
    outer.onclick?.({ target: outer });
    expect(went.home).toBe(1);
  });

  it('left or started again is the same race', async () => {
    const s = make();
    await show(s);
    await button('lggo').onclick?.();
    const f = went.f?.rally;
    const seed = f?.opts(s).seed;
    f?.again(side(s));
    expect(went.next).toBe(1);
    expect(f?.opts(s).seed).toBe(seed);
    expect(leagueOf(s).n).toBe(0);
  });

  it('does not start once the page was left', async () => {
    await show(make());
    Object.assign(outer, { isConnected: false });
    await button('lggo').onclick?.();
    expect([went.f, h.closed]).toEqual([null, 0]);
  });

  it('that cannot start leaves the page as it was', async () => {
    await show(make());
    freeHook.go = () => false;
    await button('lggo').onclick?.();
    expect(h.closed).toBe(0);
    expect([greens(), button('lggo').disabled]).toEqual([1, false]);
  });
});

describe('the results card’s line', () => {
  vi.stubGlobal('document', { createElement: () => ({}) });
  const last = { w: 1, g: 3, place: 2, pts: 9, move: 1, gear: [], paint: false, seen: false };
  const of = (note: unknown) => row({ note } as RowCtx) as { className: string; innerHTML: string } | null;
  it('is there only when a week turned over', () => {
    expect(of(undefined)).toBeNull();
    expect(of(last)?.className).toBe('lableague rose');
    expect(of(last)?.innerHTML).toContain('Up you go: Plastic group');
    expect(of({ ...last, place: 18, move: -1 })?.innerHTML).toContain('Down to: Foam group');
    expect(of({ ...last, place: 8, move: 0 })?.innerHTML).toContain('You stay');
  });
});

describe('the words', () => {
  const all = import.meta.glob<{ WORDS: Record<string, string> }>('../../i18n/lab/league/*.ts', { eager: true });
  /** "AI" and "dummies" and "not real players", as each language has them. */
  const AI: Record<string, RegExp> = {
    en: /AI dummies, not real players/,
    zh: /AI 假人，不是真人/,
  };
  it('say in fifteen languages that the others are AI', () => {
    const langs = Object.entries(all).map(
      ([path, m]) => [path.split('/').pop()?.split('.')[0] ?? '', m.WORDS] as const,
    );
    expect(langs).toHaveLength(15);
    for (const [lang, words] of langs) {
      expect(words.ai, lang).toMatch(AI[lang] ?? /(^|[^A-Za-z])(AI|IA|SI|YZ|ИИ|KI)([^A-Za-z]|$)/);
      for (const g of GROUPS.keys()) expect(words[`g${g}`], lang).toBeTruthy();
    }
  });
  it('are on the page, next to the green button', async () => {
    await show(make());
    expect(body.innerHTML.split('lginfo')[0]).toContain('All nineteen others are AI dummies, not real players.');
  });
});
