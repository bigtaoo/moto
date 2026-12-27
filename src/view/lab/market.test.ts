// G15: what the flea market's page shows, and what a tap on it does.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameNow, primeClock, raced, resetClock } from '../../clock';
import { dayOf } from '../../metrics';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import type { Host } from '../../lab/core/dept';
import { pack } from '../../lab/gear/piece';
import type { Good, Stock } from '../../lab/market/stock';
import { REDRAW_GROWS } from '../../lab/market/table';
import { parseSave, type Save } from '../../meta';

vi.stubGlobal('document', { createElement: (name: string) => ({ name, className: '', innerHTML: '' }) });

/** An element that is only its html: a button is found again by its class and its data. */
interface El {
  innerHTML: string;
  children: El[];
  dataset: Record<string, string>;
  onclick?: () => void;
  html(): string;
  all(sel: string): El[];
}
const h = vi.hoisted(() => ({
  pages: [] as { title: string; body: El }[],
  sounds: [] as string[],
  sent: [] as string[],
  /** Where the keyboard goes when what it was on is gone. */
  kept: [] as string[],
  ads: false,
  pays: true,
}));
function make(html: string): El {
  let own = html;
  let made = new Map<string, El>();
  const el = {
    dataset: {},
    children: [] as El[],
    get innerHTML() {
      return own;
    },
    set innerHTML(v: string) {
      own = v;
      made = new Map();
    },
    html: () => own + el.children.map((c) => c.html()).join(''),
    all: (sel: string): El[] => {
      const mine: El[] = [];
      for (const m of own.matchAll(/<button class="([^"]*)"([^>]*)>/g)) {
        const data = Object.fromEntries([...m[2].matchAll(/data-(\w+)="([^"]*)"/g)].map((d) => [d[1], d[2]]));
        const hit = sel.split(',').some((one) => {
          const want = one.trim();
          const cls = /^\.(\w+)/.exec(want)?.[1];
          const at = /\[data-(\w+)(?:="([^"]*)")?\]/.exec(want);
          return (
            (!cls || m[1].split(' ').includes(cls)) &&
            (!at || (at[1] in data && (at[2] === undefined || data[at[1]] === at[2])))
          );
        });
        if (!hit) continue;
        const key = `${m.index}`;
        if (!made.has(key)) made.set(key, Object.assign(make(''), { dataset: data }));
        mine.push(made.get(key) as El);
      }
      return [...mine, ...el.children.flatMap((c) => c.all(sel))];
    },
    querySelectorAll: (sel: string) => el.all(sel),
    querySelector: (sel: string) => (sel === '.pbody' ? el : (el.all(sel)[0] ?? null)),
    classList: { add: () => {} },
    scrollIntoView: () => {},
    focus: () => {},
  } as unknown as El;
  return el;
}
let asked = 0;
/** Its own test is ./sure.test.ts: here the second tap is the one that does it. */
vi.mock('./sure', () => ({ sure: () => ++asked % 2 === 0 }));
vi.mock('../thumbsLater', () => ({ fill: () => {} }));
vi.mock('../patch', async () => ({
  ...(await import('../patch.fake')),
  keepFocus: (_: unknown, ...to: string[]) => h.kept.push(to[0]),
}));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../inTurn', () => import('../patch.fake'));
vi.mock('../subpage', () => ({
  openPage: (_: unknown, title: string, html: string) => {
    const page = { title, body: make(html) };
    h.pages.push(page);
    return { el: page.body, close: () => {} };
  },
}));
vi.mock('../../cues', () => ({ cue: (n: string) => h.sounds.push(n) }));
vi.mock('../../funnel', () => ({ event: (n: string) => n !== 'wallet' && h.sent.push(n) }));
vi.mock('../../platform', () => ({
  payOn: () => false,
  rewardedReady: () => h.ads,
  showRewarded: () => (h.pays ? Promise.resolve(true) : Promise.reject(new Error('no ad'))),
}));
vi.mock('../rivalsLoad', () => ({ rivals: () => null, loadRivals: () => Promise.resolve() }));
vi.mock('../thumbs', () => ({
  rideThumb: () => '',
  weaponThumb: () => '',
  hatThumb: () => '',
  backThumb: () => '',
}));

const { goodHtml, marketHtml, open } = await import('./marketPage');
const { redrawCost, visit } = await import('../../lab/market/rules');

const WORDS = import.meta.glob<Record<string, string>>('../../i18n/lab/market/*.ts', { import: 'WORDS', eager: true });
const DAY = 86_400_000;
const T = Date.UTC(2026, 11, 24, 10);
beforeAll(async () => {
  await Promise.all([...(['core', 'lobby', 'box', 'gear', 'market'] as const).map((id) => loadWords(id)), loadLate()]);
});
beforeEach(() => {
  h.pages.length = h.sounds.length = h.sent.length = h.kept.length = 0;
  h.ads = false;
  h.pays = true;
  resetClock();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T);
});

const career = (more: object = {}, market: object = { seed: 7, from: 60 }): Save =>
  parseSave(JSON.stringify({ v: 7, races: 60, tier: 2, cash: 1e6, lab: { core: { played: 0 }, market }, ...more }));
const enter = (s: Save) => {
  let stored = 0;
  open({ app: {}, save: s, changed: () => stored++, go: () => {} } as unknown as Host);
  const body = h.pages[0].body;
  return {
    body,
    stored: () => stored,
    tap: async (sel: string) => {
      const b = body.all(sel)[0];
      expect(b, sel).toBeDefined();
      await b.onclick?.();
    },
  };
};
const stock = (goods: Good[], more: Partial<Stock> = {}): Stock => ({
  seed: 1,
  day: T / DAY - ((T / DAY) % 1),
  goods,
  sold: [],
  draws: 0,
  paid: 0,
  ...more,
});

describe('the flea market page', () => {
  it('shows every kind of good with its name', () => {
    const s = career();
    expect(goodHtml(s, { k: 'cards', id: 'w0', n: 6 })).toContain('+6');
    expect(goodHtml(s, { k: 'cards', id: 'm3', n: 3 })).toMatch(/crface[\s\S]*\+3[\s\S]*Dent[\s\S]*0 \/ 4/);
    expect(goodHtml(s, { k: 'iron' })).toContain('Iron crate');
    expect(goodHtml(s, { k: 'look', w: 'paint', i: 2 })).toMatch(/class="sw"[\s\S]*Garage/);
    expect(goodHtml(s, { k: 'look', w: 'hat', i: 2 })).toMatch(/data-art="h\w+"[\s\S]*Garage/);
    expect(goodHtml(s, { k: 'cash' })).toContain('$');
    const g = pack({ slot: 0, set: 1, q: 2, lines: [], washes: 0 });
    expect(goodHtml(s, { k: 'gear', g })).toMatch(/gtile q2[\s\S]*Helmet[\s\S]*Rare · Kitchen/);
    expect(goodHtml(s, { k: 'gear', g: -5 })).toBe('');
    const full = career({ lab: { core: { played: 0 }, mods: { stars: { m3: 6 } } } });
    expect(goodHtml(full, { k: 'cards', id: 'm3', n: 3 })).not.toContain('<em>');
  });

  it('has one green button, and greys out what the money does not reach', () => {
    const s = career({ cash: 1300 });
    const iron: Good = { k: 'iron' };
    const html = marketHtml(
      s,
      stock([{ k: 'cash' }, iron, { k: 'cards', id: 'r0', n: 6 }, iron, iron, iron]),
      T,
      false,
    );
    expect(html.match(/class="primary/g)).toHaveLength(1);
    expect(html.match(/mkbuy" data-i="\d" disabled/g)?.length).toBeGreaterThan(0);
    expect(html).toContain('New goods in 14 h');
    expect(html).not.toContain('mkad');
  });

  it('says when the next goods wait for a race', () => {
    const s = career();
    const { stock: now } = visit(s, T);
    primeClock(dayOf(T), 0);
    expect(marketHtml(s, now, T, false)).toContain('New goods in 14 h'); // the day itself is not over yet
    vi.setSystemTime(T + DAY);
    expect(marketHtml(s, now, gameNow(), false)).toContain('after your next race');
    raced();
    expect(marketHtml(s, visit(s).stock, gameNow(), false)).toContain('New goods in 14 h');
    // a clock put back: the day itself still has to go by
    expect(marketHtml(s, now, T - DAY, false)).toContain('New goods in 38 h');
  });

  it('writes the goods down on the way in, once', () => {
    const s = career();
    expect(enter(s).stored()).toBe(1);
    h.pages.length = 0;
    expect(enter(s).stored()).toBe(0);
  });

  it('takes the free one, buys another, and draws again for money', async () => {
    const s = career();
    const p = enter(s);
    await new Promise((r) => setTimeout(r)); // the late words and pictures
    await p.tap('.mkbuy[data-i="0"]');
    expect(p.body.html()).toMatch(/mkgone just">Taken/);
    expect(s.cash).toBe(1e6);
    await p.tap('.mkbuy[data-i="1"]');
    expect(p.body.html()).toMatch(/mkgone just">Sold/);
    expect(s.cash).toBeLessThan(1e6);
    const cash = s.cash;
    await p.tap('.mkdraw'); // asks
    expect(s.cash).toBe(cash);
    expect(h.sent).toHaveLength(2);
    await p.tap('.mkdraw');
    expect(s.cash).toBeLessThan(cash);
    expect(p.body.all('.mkbuy')).toHaveLength(5);
    expect(h.sounds).toEqual(['coin', 'coin', 'coin']);
    expect(h.sent).toEqual(['market_buy', 'market_buy', 'market_draw']);
  });

  it('keeps the keyboard on the stall just bought from, not on Back and not on a price (X03, 5)', async () => {
    const p = enter(career());
    await p.tap('.mkbuy[data-i="0"]');
    await p.tap('.mkbuy[data-i="3"]');
    expect(h.kept).toEqual(['.mkgone[data-i="0"]', '.mkgone[data-i="3"]']);
    // both are there, and can hold it: they are no buttons
    expect(p.body.html().match(/<strong tabindex="0" data-i="[03]" class="mkgone/g)).toHaveLength(2);
    await p.tap('.mkdraw');
    await p.tap('.mkdraw');
    expect(h.kept[2]).toBe('.mkdraw');
  });

  it('says by how much new goods get dearer, as they do, in every language (X03, 7)', async () => {
    for (const [reborn, n] of [
      [0, 15],
      [5, 15],
      [6, 17],
    ]) {
      const s = career();
      s.reborn = reborn;
      const { stock: now } = visit(s, T);
      const grows = redrawCost(s, { ...now, paid: now.paid + 1 }) / redrawCost(s, now);
      expect(grows).toBeCloseTo(REDRAW_GROWS[reborn], 2);
      expect(marketHtml(s, now, T, false)).toContain(`Costs ${n}% more each time`);
    }
    for (const [path, m] of Object.entries(WORDS)) {
      expect(m.dearer, path).toMatch(/\{n\}\s?%|%\{n\}/);
      expect(m.dearer.replace('{n}', ''), path).not.toMatch(/\d/);
    }
  });

  it('shows the new goods and takes nothing when midnight went by', async () => {
    const s = career();
    const p = enter(s);
    vi.setSystemTime(T + DAY);
    await p.tap('.mkbuy[data-i="1"]');
    expect(s.cash).toBe(1e6);
    expect(h.sounds).toEqual([]);
    expect(p.body.html()).not.toContain('mkgone');
    expect(p.stored()).toBe(2);
  });

  it('offers the ad once a day, and only one that paid brings new goods', async () => {
    h.ads = true;
    h.pays = false;
    const s = career();
    const p = enter(s);
    expect(h.sent).toEqual(['ad_offer']);
    await p.tap('.mkad');
    expect(h.sounds).toEqual([]);
    expect(p.body.all('.mkad')).toHaveLength(1);
    h.pays = true;
    await p.tap('.mkad');
    expect(h.sent).toEqual(['ad_offer', 'market_draw']);
    expect(p.body.all('.mkad')).toHaveLength(0);
    expect(s.cash).toBe(1e6);
  });
});
