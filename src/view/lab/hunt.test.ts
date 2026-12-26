// G21: the hunt's page, the way from it into a run and back, and the bar over the road: one green button at a time,
// the result with how far the next line is, and in every language the words there is room for.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Free, freeHook } from '../../free';
import { fill, money } from '../../i18n';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import { resetClock } from '../../clock';
import { huntOf } from '../../lab/hunt/state';
import { BOSSES, bossIn, EXAMINER, LINES } from '../../lab/hunt/table';
import { parseSave, type Save } from '../../meta';
import type { SideCtx } from '../../sideRaces';
import { World } from '../../sim/world';
import { weekOf } from '../../weekly';
import { createElement, GHead } from './ghead.fake';

const h = vi.hoisted(() => ({
  page: null as unknown,
  closed: 0,
  lobby: 0,
  stored: 0,
  cues: 0,
  roads: [] as number[],
  rows: {} as unknown,
  bars: [] as string[],
}));
for (const css of ['hunt', 'huntbar', 'gear', 'crew']) vi.doMock(`../../style.${css}.css`, () => ({}));
vi.mock('../../cues', () => ({ cue: () => h.cues++ }));
vi.mock('../../funnel', () => ({ event: () => {} }));
vi.mock('../../raceEnd', () => ({ raceOver: () => (h.stored++, Promise.resolve(h.rows)) }));
vi.mock('../../meta', async (real) => ({
  ...(await real<typeof import('../../meta')>()),
  storeSave: () => h.stored++,
}));
vi.mock('../sceneryLoad', () => ({
  loadRoads: (c: number) => {
    h.roads.push(c);
    return Promise.resolve();
  },
}));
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
vi.mock('./huntBar', () => ({
  huntBar: (_: unknown, who: string, hp: number) => {
    h.bars.push(`up ${who} ${hp}`);
    return { watch: () => h.bars.push('watch'), off: () => h.bars.push('off') };
  },
}));

/** An element whose button is read out of its own HTML. */
class El {
  go: { disabled: boolean; onclick?: () => Promise<void>; focus(): void } | null = null;
  rows = 0;
  private html = '';
  get innerHTML(): string {
    return this.html;
  }
  set innerHTML(s: string) {
    this.html = s;
    this.go = s.includes('hugo') ? { disabled: false, focus: () => {} } : null;
  }
  querySelector(sel: string): unknown {
    if (sel === '.hurows') return { replaceChildren: () => this.rows++ };
    return sel === '.hugo' ? this.go : null;
  }
}

const { open } = await import('./huntPage');
await Promise.all(['hunt', 'gear', 'core', 'lobby'].map((d) => loadWords(d as 'hunt')).concat(loadLate()));

vi.stubGlobal('document', { createElement });
const flush = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r));
};
const W = weekOf(Date.now());
const make = (hunt: object = {}): Save => parseSave(JSON.stringify({ v: 7, races: 80, cash: 1000, lab: { hunt } }));
let body: El;
let changed: number;
let back: { onclick?: () => void };
let head: GHead;
let el: { isConnected: boolean; onclick?: (e: unknown) => void };

function pageOf(): void {
  body = new El();
  back = {};
  head = new GHead();
  const page = {
    isConnected: true,
    classList: { add: () => {} },
    querySelector: (s: string) => (s === '.hupage' ? body : s === '.back' ? back : s === '.ghead' ? head : null),
  };
  el = page;
  h.page = { el: page, close: () => h.closed++ };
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
}
const went = { f: null as Free | null, home: 0, next: 0 };
const side = (save: Save): SideCtx =>
  ({ save, shown: () => {}, home: () => went.home++, next: () => went.next++ }) as unknown as SideCtx;
/** A race that is over with `score` off the boss. */
const over = (score: number): World =>
  ({ hunt: { score, bars: Math.floor(score / 4000), blows: 9, bumps: 1 }, divIndex: 0 }) as unknown as World;
const rally = () => {
  const r = went.f?.rally;
  if (!r) throw new Error('no race');
  return r;
};
async function whistle(s: Save, score: number): Promise<void> {
  rally().opts(s);
  pageOf();
  rally().done(side(s), over(score), 0);
  await flush();
}
const greens = (): number => body.innerHTML.split('class="primary').length - 1;

beforeEach(() => {
  resetClock();
  Object.assign(h, { closed: 0, lobby: 0, stored: 0, cues: 0, rows: {}, roads: [], bars: [] });
  changed = 0;
  Object.assign(went, { f: null, home: 0, next: 0 });
  freeHook.go = (f) => {
    went.f = f;
    return true;
  };
});

describe('the hunt’s page', () => {
  it('has the cash in its head, before a run and after it (X03, 8)', async () => {
    const s = make();
    await show(s);
    expect(head.says).toBe('$1,000');
    await body.go?.onclick?.();
    await whistle(s, 13_000);
    expect(s.cash).toBeGreaterThan(1000);
    expect(head.says).toBe(money(s.cash));
  });

  it('has the boss, the level, the three lines and one green button', async () => {
    await show(make());
    expect(body.innerHTML).toContain('Level 1');
    expect(body.innerHTML).toContain('Start run 1');
    expect(body.innerHTML).toContain('12,000 to go to the next line');
    expect(body.innerHTML.split('<li').length - 1).toBe(3);
    expect(body.innerHTML).not.toContain('one level up');
    expect(greens()).toBe(1);
    expect(changed).toBe(1);
  });

  it('shows the week’s runs, what they come to and the lines they crossed', async () => {
    await show(make({ w: W, lv: 4, up: true, top: [9000, 7000, 100], n: 5, got: 1 }));
    expect(body.innerHTML).toContain('<b>9,000</b><b>7,000</b><b>100</b>');
    expect(body.innerHTML).toContain('16,100');
    expect(body.innerHTML.split('<li class="ok"').length - 1).toBe(1);
    expect(body.innerHTML).toContain('7,900 to go to the next line');
    expect(body.innerHTML).toContain('Start run 6');
    expect(changed).toBe(0);
  });

  it('says why the boss is a level higher until the week’s first run', async () => {
    await show(make({ w: W, lv: 4, up: true }));
    expect(body.innerHTML).toContain('one level up');
  });

  it('pays on opening what last week still owed', async () => {
    const s = make({ w: W - 1, lv: 2, top: [13000], n: 1, got: 0 });
    await show(s);
    expect(body.innerHTML).toContain('Still owed from last week');
    expect(h.cues).toBe(1);
    expect(huntOf(s).got).toBe(0);
  });

  it('fetches the examiner’s road in the examiner’s week', async () => {
    for (let i = 0; i < BOSSES.length; i++) {
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + i * 7 * 86_400_000 });
      resetClock(); // a week on is seven days, all a clock has (§3.3.215)
      h.roads = [];
      await show(make({ w: W + i, lv: 1 }));
      vi.useRealTimers();
      const judge = bossIn(W + i) === EXAMINER;
      expect(h.roads).toEqual([judge ? 6 : 0]);
      expect(body.innerHTML.split('huhead')[1].split('huroad')[0].includes('Examiner')).toBe(judge);
    }
  });
});

describe('a run', () => {
  it('starts from the button with the bar full, and its result says how far the next line is', async () => {
    const s = make({ w: W, lv: 1, top: [], n: 0 });
    await show(s);
    await body.go?.onclick?.();
    expect([h.closed, h.lobby]).toEqual([1, 1]);
    expect(rally().name).toContain('Level 1');
    const w = new World(rally().opts(s));
    expect(rally().note?.({ type: 'hit' } as never, w)).toBe(false);
    expect(h.bars.map((b) => b.split(' ')[0])).toEqual(['up', 'watch']);
    expect(w.hunt?.left).toBe(4000);

    await whistle(s, 9000);
    expect(h.bars[h.bars.length - 1]).toBe('off');
    expect(h.stored).toBe(1);
    expect(body.innerHTML).toContain('<b class="huoff">9,000</b>');
    expect(body.innerHTML).toContain('Bars emptied: 2');
    expect(body.innerHTML).toContain('One of your best three');
    expect(body.innerHTML).toContain('3,000 to go to the next line');
    expect(greens()).toBe(1);
    back.onclick?.();
    expect(went.home).toBe(1);
  });

  it('shows what a line paid, gear and all, and a run that does not count', async () => {
    const s = make({ w: W, lv: 1, top: [12000, 12000, 11000], n: 3, got: 2 });
    await show(s);
    await body.go?.onclick?.();
    await whistle(s, 20000);
    expect(body.innerHTML).toContain('Line crossed!');
    expect(body.innerHTML).toContain('All three lines crossed');
    expect(h.cues).toBe(1);
    expect(huntOf(s).got).toBe(LINES.length);
    await body.go?.onclick?.();
    await whistle(s, 50);
    expect(body.innerHTML).toContain('Not one of your best three');
    el.onclick?.({ target: el });
    expect(went.home).toBe(1);
  });

  it('starts over as the same run, and settles once', async () => {
    const s = make({ w: W, lv: 1 });
    await show(s);
    await body.go?.onclick?.();
    const first = rally().opts(s).seed;
    rally().again(side(s));
    expect(went.next).toBe(1);
    expect(rally().opts(s).seed).toBe(first);
    expect(h.bars.map((b) => b.split(' ')[0])).toEqual(['up', 'off', 'up']);
    await whistle(s, 100);
    rally().done(side(s), over(100), 0);
    expect(went.home).toBe(1);
    expect(huntOf(s).n).toBe(1);
    expect(late.slice(-2)).toEqual([false, true]);
  });

  it('does not start from a page that was left, or while the game is elsewhere', async () => {
    const s = make({ w: W });
    await show(s);
    el.isConnected = false;
    await body.go?.onclick?.();
    expect(went.f).toBe(null);
    await show(s);
    freeHook.go = () => false;
    await body.go?.onclick?.();
    expect(h.closed).toBe(0);
    expect(body.go?.disabled).toBe(false);
  });
});

describe('the words', () => {
  const all = Object.entries(
    import.meta.glob<Record<string, string>>('../../i18n/lab/hunt/*.ts', { import: 'WORDS', eager: true }),
  );
  it('are there in fifteen languages, short, and with the same holes', () => {
    expect(all.length).toBe(15);
    const en = all.find(([f]) => f.includes('/en.'))?.[1] ?? {};
    const holes = (s: string): string => (s.match(/\{\w+\}/g) ?? []).join();
    for (const [f, t] of all)
      for (const [k, s] of Object.entries(t)) {
        expect(holes(s), `${f} ${k}`).toBe(holes(en[k]));
        expect(fill(s, { n: 1 }).length, `${f} ${k}`).toBeLessThan(k === 'rule' ? 48 : 105);
      }
  });
});
