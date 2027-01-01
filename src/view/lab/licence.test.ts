// G10: what the licence office's page and its line on the results card say, and where their buttons lead.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cupRaces } from '../../cup';
import { num } from '../../i18n';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import type { Finish, Host, RowCtx } from '../../lab/core/dept';
import { recommended } from '../../lab/core/power';
import { lab } from '../../lab/core/run';
import { parseSave, type Save } from '../../meta';
import { labHook } from '../../raceOpts';

interface El {
  className: string;
  innerHTML: string;
  buttons: Record<string, { onclick?: () => void; disabled?: boolean }>;
  querySelector(sel: string): unknown;
  remove(): void;
  replaceWith(o: unknown): void;
  gone: boolean;
}
const h = vi.hoisted(() => ({ made: [] as unknown[], closed: 0, opened: [] as unknown[][], fanfare: 0 }));
/** An element that finds a button by its class, or by its tag, in what it was given to draw. */
function el(): El {
  const e: El = {
    className: '',
    innerHTML: '',
    buttons: {},
    gone: false,
    querySelector(sel) {
      const there = sel === 'button' ? e.innerHTML.includes('<button') : e.innerHTML.includes(sel.slice(1));
      return there ? (e.buttons[sel] = {}) : null;
    },
    remove: () => (e.gone = true),
    replaceWith: () => (e.gone = true),
  };
  h.made.push(e);
  return e;
}
vi.stubGlobal('document', { createElement: el, getElementById: () => ({}) });
vi.mock('../patch', () => import('../patch.fake'));
vi.mock('../audio', () => ({ sfx: { fanfare: () => h.fanfare++ } }));
vi.mock('../../onward', () => ({ onward: (_: unknown, ride: boolean) => rode.push(ride) }));
vi.mock('../../lab/core/open', () => ({
  openDept: (...a: unknown[]) => {
    h.opened.push(a);
    return Promise.resolve(true);
  },
}));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../inTurn', () => import('../patch.fake'));
vi.mock('../subpage', () => ({
  openPage: () => {
    const body = el();
    return { el: { classList: { add: () => {} }, querySelector: () => body }, close: () => h.closed++ };
  },
}));

const { bodyHtml, open } = await import('./licencePage');
const { row } = await import('./licenceRow');
const { officeOf, sit, skipPower } = await import('../../lab/licence/rules');

const last = () => h.made[h.made.length - 1] as El;
const rode: boolean[] = [];
beforeAll(async () => {
  await Promise.all([loadWords('core'), loadWords('lobby'), loadWords('licence'), loadLate()]);
});
beforeEach(() => {
  rode.length = 0;
  h.made.length = h.opened.length = h.closed = h.fanfare = 0;
  labHook.over = {} as never;
});
afterEach(() => {
  labHook.over = undefined;
  vi.restoreAllMocks();
});

const save = (more: object = {}): Save =>
  parseSave(JSON.stringify({ v: 7, races: 100, cash: 4321, garage: { cur: 0, owned: [0, 1] }, ...more }));
const champion = (reborn = 0): Save =>
  save({ reborn, tier: 2, div: 4, reach: 4, endless: 1, lab: { licence: { earned: reborn } } });
const strong = (s: Save): void => {
  vi.spyOn(lab, 'adds').mockReturnValue([
    { id: 'research', add: { attack: skipPower(s), defence: skipPower(s) } },
  ] as never);
};
const show = (s: Save) => {
  let stored = 0;
  const appended: El[] = [];
  const app = { appendChild: (e: El) => appended.push(e) } as unknown as HTMLElement;
  open({ app, save: s, changed: () => stored++, go: () => {} } as Host);
  return { body: last(), appended, stored: () => stored };
};
const greens = (html: string) => html.split('class="primary').length - 1;

describe('the page', () => {
  it('shows the seven classes, the pay of each, and what the exam waits for', () => {
    const html = bodyHtml(save({ tier: 1 }));
    for (const s of ['×1', '×1.7', '×19', 'title="Class C"', 'title="Legend"', 'Exam: Class C', 'Yours: 1,000'])
      expect(html).toContain(s);
    expect(html).toContain('First win this season title: Legend');
    expect(html).not.toContain('Cup in one race');
    expect(greens(html)).toBe(0);
  });

  it('asks for the exam, and says that a cup begun is dropped', () => {
    const s = champion();
    expect(bodyHtml(s)).not.toContain('This drops the cup');
    s.cup.race = 2;
    expect(bodyHtml(s)).toContain('This drops the cup');
    expect(greens(bodyHtml(s))).toBe(1);
    // §3.3.217: and what it costs to fail
    expect(bodyHtml(s)).toContain('Failing costs nothing more');
    const p = show(s);
    p.body.buttons['.lcsit'].onclick?.();
    expect([cupRaces(s.cup), p.stored(), h.closed, rode]).toEqual([1, 1, 1, [true]]);
  });

  it('rides on into an exam asked for, or calls it off', () => {
    const s = champion();
    sit(s, 'exam', 1);
    const p = show(s);
    expect(p.body.innerHTML).toContain('Your next race is the exam.');
    p.body.buttons['.lcride'].onclick?.();
    p.body.buttons['.lcoff'].onclick?.();
    expect([rode, cupRaces(s.cup) > 1]).toEqual([[true, false], true]);
  });

  it('shows with the passed exam what stays and what comes, then promotes with a ceremony', () => {
    const s = champion(2);
    officeOf(s).passed = true;
    const p = show(s);
    const html = p.body.innerHTML;
    // §3.3.217: what the next class asks at its start, against what the player will have there
    expect(html).toContain(num(recommended(3, 0)));
    expect(s.reborn).toBe(2);
    for (const x of [
      'You keep',
      '$4,321',
      'Rides: 2',
      'The whole crash lab',
      'You get',
      '×5',
      'layers: 8\u2060–\u20609',
    ])
      expect(html).toContain(x);
    for (const x of [
      'Bronze nameplate frame',
      'A safe to open',
      'A fine piece of gear for the weakest slot ×2',
      'Starts over: the season and the three upgrades',
    ])
      expect(html).toContain(x);
    expect(greens(html)).toBe(1);
    p.body.buttons['.lctake'].onclick?.();
    expect([s.reborn, s.cash, p.stored(), h.fanfare]).toEqual([3, 4321, 1, 1]);
    const [up] = p.appended;
    for (const x of ['Promoted!', 'Class A', '<s>×2.8</s>', '×5', 'You keep', '$4,321'])
      expect(up.innerHTML).toContain(x);
    up.buttons['.lcgo'].onclick?.();
    expect([up.gone, rode]).toEqual([true, [true]]);
  });

  it('gives a paint in the first classes, and says at the top what an endless level does', () => {
    const s = champion();
    officeOf(s).passed = true;
    expect(bodyHtml(s)).toContain('New paint:');
    expect(bodyHtml(champion(6))).toContain('makes rivals 8% stronger');
  });

  it('offers a cup in one race to who is strong enough, and says from what power', () => {
    const s = save({ reborn: 1, lab: { licence: { earned: 1 } } });
    expect(bodyHtml(s)).toContain('Power needed: 1,767');
    expect(bodyHtml(s)).not.toContain('lcskip');
    strong(s);
    const p = show(s);
    p.body.buttons['.lcskip'].onclick?.();
    expect([cupRaces(s.cup), rode]).toEqual([1, [true]]);
    expect(bodyHtml(s)).toContain('Your next race decides the whole cup.');
  });

  it('says why there is no cup in one race at a division behind the furthest (§3.3.211)', () => {
    const s = save({ reborn: 1, div: 1, reach: 2, lab: { licence: { earned: 1 } } });
    strong(s);
    expect(bodyHtml(s)).not.toContain('lcskip');
    expect(bodyHtml(s)).toContain('Only at the furthest division you have reached.');
    s.div = 2;
    expect(bodyHtml(s)).toContain('lcskip');
    expect(bodyHtml(s)).not.toContain('Only at the furthest division');
  });

  it('tells a career held back why its rivals are weaker', () => {
    expect(bodyHtml(save({ reborn: 4 }))).toContain('For now your rivals are weaker than your class');
  });
});

describe('the line on the results card', () => {
  const ctx = (s: Save, note: unknown = null): RowCtx => ({ save: s, note, finish: {} as Finish }) as RowCtx;
  const text = (s: Save, note: unknown = null) => row(ctx(s, note))?.innerHTML ?? '';

  it('is not there without the office, or with nothing to say', () => {
    expect(row(ctx(save()))).toBeNull();
    expect(row(ctx(save({ lab: { licence: {} } })))).toBeNull();
  });

  it('says how the single race went and what is next', () => {
    const s = champion();
    expect(text(s)).toContain('Licence exam');
    expect(text(s, { paper: 'exam', won: false })).toContain('Exam failed');
    officeOf(s).passed = true;
    expect(text(s, { paper: 'exam', won: true })).toContain('Exam passed: Class C');
    const c = save({ reborn: 1, lab: { licence: { earned: 1 } } });
    expect(text(c, { paper: 'skip', won: true })).toContain('Cup won in one race!');
    expect(text(c, { paper: 'skip', won: false })).toContain('Not first');
    strong(c);
    expect(text(c)).toContain('strong enough');
  });

  it('opens the office, and draws itself again when that changed something', () => {
    const s = champion();
    const e = row(ctx(s)) as unknown as El;
    e.buttons.button.onclick?.();
    expect(h.opened[0][0]).toBe('licence');
    (h.opened[0][3] as () => void)();
    expect(e.gone).toBe(true);
    const f = row(ctx(s)) as unknown as El;
    f.buttons.button.onclick?.();
    s.endless = 0;
    (h.opened[1][3] as () => void)();
    expect(f.gone).toBe(true);
  });
});
