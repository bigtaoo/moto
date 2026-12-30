// G05: the crates' line on the results card and their page, on as much of a page as they touch: which buttons
// there are, what a tap pays, and that the ad is offered, paid and counted only when it should be.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adsToday, countAd, LAB_AD_CAP } from '../../adCap';
import { parseSave, type Save } from '../../meta';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import type { RowCtx } from '../../lab/core/dept';
import { lab } from '../../lab/core/run';
import { coreOf } from '../../lab/core/state';
import { give } from '../../lab/core/wallet';

const h = vi.hoisted(() => ({
  events: [] as string[],
  ready: true,
  ad: (): Promise<boolean> => Promise.resolve(true),
  rivals: null as unknown,
  body: null as unknown,
  opened: [] as (() => void)[],
}));
vi.mock('../../style.box.css', () => ({}));
vi.mock('../../style.boxrow.css', () => ({}));
vi.mock('../../cues', () => ({ cue: () => {} }));
vi.mock('../../funnel', () => ({ event: (n: string) => h.events.push(n) }));
vi.mock('../../platform', () => ({ rewardedReady: () => h.ready, showRewarded: () => h.ad() }));
vi.mock('../garage', () => ({ rideName: (i: number) => `ride ${i}` }));
vi.mock('../thumbs', () => ({ rideThumb: () => '', weaponThumb: () => '' }));
vi.mock('../rivalsLoad', () => ({
  rivals: () => h.rivals,
  loadRivals: () => {
    const weapon = new Proxy({}, { get: (_, kind) => [`A ${String(kind)}`] });
    h.rivals = { gear: {}, talk: { gearText: () => ({ weapon }) } };
    return Promise.resolve();
  },
}));
vi.mock('../patch', () => import('../patch.fake'));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../inTurn', () => import('../patch.fake'));
vi.mock('../subpage', () => ({
  openPage: () => ({
    el: { classList: { add: () => {} }, querySelector: (s: string) => (s === '.boxes' ? h.body : null) },
  }),
}));
vi.mock('../../lab/core/open', () => ({
  openDept: (_id: string, _s: Save, _app: unknown, redraw: () => void) => {
    h.opened.push(redraw);
    return Promise.resolve(true);
  },
}));

/** An element whose buttons are read out of its own HTML. */
class El {
  className = '';
  buttons: {
    cls: string;
    pick?: string;
    dataset: { pick?: string };
    innerHTML: string;
    disabled: boolean;
    onclick?: () => void;
    focus(): void;
  }[] = [];
  now: El = this;
  private html = '';
  get innerHTML(): string {
    return this.html;
  }
  set innerHTML(s: string) {
    this.html = s;
    this.buttons = [...s.matchAll(/<button class="([^"]*)"(?: data-pick="(\d)")?>(.*?)<\/button>/gs)].map((m) => ({
      cls: m[1],
      dataset: { pick: m[2] },
      innerHTML: m[3],
      disabled: false,
      focus: () => {},
    }));
  }
  querySelectorAll(sel: string): El['buttons'] {
    if (sel === 'button') return this.buttons;
    if (sel === '[data-pick]') return this.buttons.filter((b) => b.dataset.pick !== undefined);
    return this.buttons.filter((b) => b.cls.split(' ').includes(sel.slice(1)));
  }
  querySelector(sel: string): El['buttons'][number] | null {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  replaceWith(e: El): void {
    this.now = e;
  }
}
const app = {};
vi.stubGlobal('document', { createElement: () => new El(), getElementById: () => app });

const { bayOf } = await import('../../lab/box/bay');
const { open } = await import('./boxPage');
const { row } = await import('./boxRow');
await Promise.all([loadWords('box'), loadWords('mods'), loadWords('core'), loadWords('lobby'), loadLate()]);

const flush = () => new Promise((r) => setTimeout(r));
/** A save past its first races with `paper` crates waiting. */
function saved(paper: number): Save {
  const s = parseSave(JSON.stringify({ v: 7, races: 9, lab: { core: { played: 9 }, box: { seed: 3, toward: 1 } } }));
  bayOf(s).have.paper = paper;
  return s;
}
let body: El;
let stored: number;
function page(s: Save): El {
  body = new El();
  h.body = body;
  open({ app: app as HTMLElement, save: s, changed: () => stored++, go: () => {} });
  return body;
}
const tap = (sel: string, n = 0): void => {
  const b = body.querySelectorAll(sel)[n];
  if (!b || b.disabled) throw new Error(`no ${sel} to tap`);
  b.onclick?.();
};
const count = (sel: string): number => body.querySelectorAll(sel).length;

beforeEach(() => {
  vi.restoreAllMocks();
  h.events.length = 0;
  h.opened.length = 0;
  h.ready = true;
  h.ad = () => Promise.resolve(true);
  h.rivals = null;
  stored = 0;
});

describe('the crates’ page', () => {
  it('opens the crate by coming here, takes one of three, and goes on to the next one', () => {
    const s = saved(2);
    page(s);
    expect([count('[data-pick]'), count('.boxall'), stored]).toEqual([3, 1, 1]); // stored as it was seen
    expect(body.className).toBe('boxes fresh');
    const cash = s.cash;
    tap('[data-pick]', 1); // cards, cash, data
    expect(s.cash).toBeGreaterThan(cash);
    expect([count('[data-pick]'), count('.boxnext'), stored]).toEqual([0, 1, 2]);
    tap('.boxnext');
    expect(count('[data-pick]')).toBe(3);
    tap('[data-pick]', 2);
    expect(count('button')).toBe(0);
    expect(body.innerHTML).toContain('boxbar');
    expect(coreOf(s).data).toBeGreaterThan(0);
  });

  it('brings in what other departments left in the ledger', () => {
    const s = saved(0);
    give(s, { boxes: { iron: 1 } }, 'hunt');
    expect(page(s).innerHTML).toContain('crate iron opens');
    expect(coreOf(s).boxes).toEqual({});
  });

  it('with none waiting says how far the next is and where they come from', () => {
    page(saved(0));
    expect(body.innerHTML.match(/crate (paper|iron|safe) shut/g)).toHaveLength(3);
    expect([count('button'), stored]).toEqual([0, 0]);
  });

  it('shows the crate that was looked at as it was, and stores nothing for it', async () => {
    const s = saved(1);
    page(s);
    await flush(); // the newer weapons' names are in
    const first = page(s)
      .querySelectorAll('[data-pick]')
      .map((b) => b.innerHTML);
    expect(
      page(s)
        .querySelectorAll('[data-pick]')
        .map((b) => b.innerHTML),
    ).toEqual(first);
    expect(stored).toBe(1);
  });

  it('names a newer weapon once its chunk is in', async () => {
    const s = saved(1);
    bayOf(s).out = {
      kind: 'paper',
      things: [
        { is: 'cards', cash: 0, data: 0, id: 'w5', n: 6 },
        { is: 'cash', cash: 5, data: 0 },
        { is: 'data', cash: 0, data: 5 },
      ],
    };
    page(s);
    expect(body.innerHTML).not.toContain('A cone');
    await flush();
    expect(body.querySelectorAll('[data-pick]')[0].innerHTML).toContain('A cone');
  });
});

describe('the star a crate brought the cards for (§3.3.273)', () => {
  /** A new player on the card of race 2, the crate's first cards taken. */
  const first = (more: object = {}, paper = 1): Save => {
    const s = parseSave(JSON.stringify({ v: 7, races: 2, cash: 2600, lab: { core: { played: 0 } }, ...more }));
    bayOf(s).have.paper = paper;
    page(s);
    tap('[data-pick]', 0);
    return s;
  };
  const stars = (s: Save): unknown => (s.lab.mods as { stars?: object } | undefined)?.stars;

  it('is fitted there with one tap, for its cards and $250', () => {
    vi.spyOn(lab, 'open').mockReturnValue(true);
    const s = first();
    expect(coreOf(s).cards).toEqual({ r0: 4 });
    expect(body.innerHTML).toContain('Fit star 2');
    expect([count('.primary'), count('.boxnext')]).toEqual([1, 0]);
    const was = stored;
    tap('.boxfit');
    expect([s.cash, stars(s), stored]).toEqual([2350, { r0: 2 }, was + 1]);
    expect(coreOf(s).cards.r0 ?? 0).toBe(0);
    expect(body.innerHTML).toContain('Star 2 is on. Your ride takes hits better now.');
    expect(count('button')).toBe(0); // the third star is twenty cards away
  });

  it('comes before the next crate, which can still be opened without it', () => {
    vi.spyOn(lab, 'open').mockReturnValue(true);
    const s = first({}, 2);
    expect(body.querySelectorAll('.primary').map((b) => b.cls)).toEqual(['primary boxfit']);
    tap('.boxfit');
    expect(body.querySelectorAll('.primary').map((b) => b.cls)).toEqual(['primary boxnext']);
    tap('.boxnext');
    expect([count('[data-pick]'), stars(s)]).toEqual([3, { r0: 2 }]);
  });

  it('is not offered without the cash, nor while the mod bay is shut', () => {
    const open = vi.spyOn(lab, 'open').mockReturnValue(true);
    first({ cash: 200 });
    expect(count('.boxfit')).toBe(0);
    first();
    expect(count('.boxfit')).toBe(1);
    open.mockReturnValue(false);
    first();
    expect(count('.boxfit')).toBe(0);
  });
});

describe('a crate with gear in it (G12)', () => {
  it('names the piece once its words are in, and puts all of it in the backpack', async () => {
    const s = saved(0);
    s.races = 60;
    bayOf(s).have.safe = 1;
    vi.spyOn(lab, 'open').mockReturnValue(true);
    page(s);
    vi.mocked(lab.open).mockRestore();
    await flush();
    const plate = [...(bayOf(s).out?.things ?? [])].findIndex((t) => t.is === 'gear');
    expect(plate).toBeGreaterThan(0);
    const html = body.querySelectorAll('[data-pick]')[plate].innerHTML;
    expect(html).toContain('gtile');
    expect(html).not.toMatch(/undefined|NaN|\{\w+\}/);
    tap('[data-pick]', plate);
    expect(coreOf(s).gear).toHaveLength(3);
  });
});

describe('the ad for all three', () => {
  it('pays the three things and counts one of the day’s', async () => {
    const s = saved(1);
    page(s);
    tap('.boxall');
    await flush();
    expect(body.innerHTML.match(/boxthing got/g)).toHaveLength(3);
    expect([adsToday(s, 'box_all'), bayOf(s).have.paper]).toEqual([1, 0]);
  });

  it('that did not pay leaves the crate to be picked from', async () => {
    const s = saved(1);
    for (const ad of [() => Promise.resolve(false), () => Promise.reject(new Error('no'))]) {
      h.ad = ad;
      page(s);
      tap('.boxall');
      expect(body.buttons.every((b) => b.disabled)).toBe(true); // no pick behind the ad's back
      await flush();
      expect([count('[data-pick]'), adsToday(s, 'box_all'), bayOf(s).have.paper]).toEqual([3, 0, 1]);
    }
  });

  it('pays nothing twice when the crate was emptied meanwhile', async () => {
    const s = saved(2);
    let done = (_: boolean): void => {};
    h.ad = () => new Promise((r) => (done = r));
    page(s);
    tap('.boxall');
    page(s); // left, and come again
    tap('[data-pick]', 0);
    done(true);
    await flush();
    expect([adsToday(s, 'box_all'), bayOf(s).have.paper]).toEqual([0, 1]);
  });

  it('is not offered without ads, or past the day’s cap', () => {
    h.ready = false;
    page(saved(1));
    expect(count('.boxall')).toBe(0);
    h.ready = true;
    const s = saved(1);
    for (let i = 0; i < LAB_AD_CAP.box_all; i++) countAd(s, 'box_all');
    page(s);
    expect(count('.boxall')).toBe(0);
  });
});

describe('the crates’ line on the results card', () => {
  const draw = (s: Save): El | null => row({ save: s } as unknown as RowCtx) as unknown as El | null;

  it('is not there before the department opened', () => {
    expect(draw(parseSave(null))).toBeNull();
  });

  it('says how far the next one is, with nothing to tap', () => {
    const el = draw(saved(0));
    expect([el?.buttons.length, el?.className]).toEqual([0, 'labbox']);
    expect(el?.innerHTML).toContain('boxbar');
  });

  it('opens the page, once a tap, and is drawn again when a crate was emptied', async () => {
    const s = saved(1);
    const el = draw(s);
    const b = el?.buttons[0];
    b?.onclick?.();
    expect([h.opened.length, b?.disabled]).toEqual([1, true]);
    await flush();
    expect(b?.disabled).toBe(false);
    bayOf(s).have.paper = 0;
    h.opened[0]();
    expect(el?.now.className).toBe('labbox');
  });
});
