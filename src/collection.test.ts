// S14: the collection's rules -- the save's `col` read back safely, the book's pages and their rewards,
// the tiered achievements, the wardrobe's sources, and what a finished race counts (src/raceTally.ts).
import { describe, it, expect, vi } from 'vitest';
import { colOf, see } from './col';
import { PAGES, PAGE_PRIZE, RIVALS, HAZARDS, WEAPONS, entries, bookCount, pageDone, claimPage } from './book';
import { TRACKS, ACH2_IDS, unlock2, target, achTotal } from './ach2';
import { ACH_ALL, ACH_IDS } from './rewards';
import {
  EPIC,
  HALO,
  ASTRO,
  JETPACK,
  LEVEL_HATS,
  LEAGUE_PAINTS,
  SPONSOR_HATS,
  SPONSOR_PAINTS,
  OLD,
  rarity,
  source,
  count,
  give,
  owns,
  extend,
} from './wardrobe';
import { LEVEL_PAINTS } from './wardrobeMore';
import { PAINTS, HATS, BACKS, NOT_SOLD, wearTier, wear } from './shop';
import { parseSave, type Save } from './meta';
import { World } from './sim/world';
import { weekRows } from './weekly';
import { MUTATORS, weeklyMutator } from './sim/fun';
import { SEASON_RIDES } from './sim/ladder';

const events: { name: string; data?: Record<string, unknown> }[] = [];
vi.mock('./funnel', () => ({ event: (name: string, data?: Record<string, unknown>) => events.push({ name, data }) }));
const { tallyRace, metIn } = await import('./raceTally');

extend();
const fresh = (): Save => parseSave(null);

describe('the save keeps the collection safely', () => {
  it('reads a fresh save as empty, and writes the checked shape back', () => {
    const s = fresh();
    const c = colOf(s);
    expect(c.seen).toEqual({ r: [], w: [], h: [], t: [] });
    expect(c.n).toEqual({ near: 0, shoves: 0, falls: 0, tasks: 0 });
    expect(s.col).toBe(c);
  });

  it('drops junk: bad counts to 0, non-strings and duplicates out of the lists', () => {
    const s = fresh();
    s.col = {
      seen: { r: ['Dent', 'Dent', 4, 'x'.repeat(40)], w: 'pan' },
      n: { near: -3, shoves: '12', falls: NaN },
      ach: [1, 'kos1'],
    };
    const c = colOf(s);
    expect(c.seen.r).toEqual(['Dent']);
    expect(c.seen.w).toEqual([]);
    expect(c.n).toEqual({ near: 0, shoves: 12, falls: 0, tasks: 0 });
    expect(c.ach).toEqual(['kos1']);
  });

  it('marks things met once, and says when one was new', () => {
    const c = colOf(fresh());
    expect(see(c, 'h', ['cow', 'ice'])).toBe(true);
    expect(see(c, 'h', ['cow'])).toBe(false);
    expect(c.seen.h).toEqual(['cow', 'ice']);
  });
});

describe('the wardrobe', () => {
  it('has 29 hats, 129 paints and 8 back items, old indices first', () => {
    expect(HATS.length).toBe(29);
    expect(PAINTS.length).toBe(129);
    expect(BACKS.length).toBe(8);
    expect(count('hat')).toBe(29);
    expect(HATS[0]).toBe('none');
    expect(BACKS[0]).toBe('none');
    expect(OLD).toEqual({ paint: 10, hat: 7, back: 1 });
    extend(); // a second call adds nothing
    expect(HATS.length).toBe(29);
  });

  it('keeps the top tiers out of the shop: epic only from the weeks, a level, a sponsor or the league, legendary from the book, an achievement, a rebuild, a level, a sponsor or the league', () => {
    for (const k of ['paint', 'hat', 'back'] as const) {
      for (let i = 0; i < count(k); i++) {
        const r = rarity(k, i);
        const src = source(k, i);
        if (r === 2) expect(['week', 'track', 'level', 'sponsor', 'league'], `${k}${i}`).toContain(src);
        if (r === 3) expect(['book', 'ach', 'reborn', 'level', 'sponsor', 'league'], `${k}${i}`).toContain(src);
        if (src !== 'shop') expect(wearTier(k, i) === NOT_SOLD || src === 'reborn', `${k}${i}`).toBe(true);
      }
    }
    for (const l of EPIC) expect(rarity(l.k, l.i)).toBe(2);
    for (const l of [HALO, ASTRO, JETPACK]) expect(rarity(l.k, l.i)).toBe(3);
  });

  it('never sells a look that is not for sale, at any price', () => {
    const s = fresh();
    s.tier = 9;
    s.show = 1e9;
    expect(wear(s, 'hat', HALO.i)).toBe(false);
    expect(wear(s, 'back', 1)).toBe(true); // the cape is
    expect(s.back.cur).toBe(1);
    expect(wear(s, 'back', 99)).toBe(false);
  });

  it('gives a look once, kept and not worn', () => {
    const s = fresh();
    expect(give(s, HALO)).toBe(true);
    expect(give(s, HALO)).toBe(false);
    expect(owns(s, HALO)).toBe(true);
    expect(s.hat.cur).toBe(0);
    expect(wear(s, 'hat', HALO.i)).toBe(true);
  });
});

describe('the book', () => {
  it('has a page for every kind, the rivals and hazards all listed', () => {
    const s = fresh();
    const c = colOf(s);
    expect(PAGES).toHaveLength(9);
    expect(entries(s, c, 'r').map((e) => e.id)).toEqual([...RIVALS]);
    expect(entries(s, c, 'h').map((e) => e.id)).toEqual([...HAZARDS]);
    expect(entries(s, c, 'w').map((e) => e.id)).toEqual(['pan', 'bat', 'oil', 'noodle', 'chicken', 'cone', 'foam']);
    // G17: a licence class' weapon is in it once met
    c.seen.w = ['hammer'];
    expect(entries(s, c, 'w').map((e) => e.id)).toEqual([...WEAPONS, 'hammer']);
    c.seen.w = [];
    expect(entries(s, c, 't')).toHaveLength(MUTATORS.length);
    expect(entries(s, c, 'ride')).toHaveLength(SEASON_RIDES);
    // G17: a licence class' ride is in it once bought
    s.garage.owned.push(8);
    expect(entries(s, c, 'ride').map((e) => e.id)).toEqual(['0', '1', '2', '3', '4', '5', '8']);
    s.garage.owned.pop();
    expect(entries(s, c, 'ach')).toHaveLength(ACH_ALL);
  });

  it('shows a licence class’s hazards once met, and never asks for them (G18a)', () => {
    const s = fresh();
    const c = colOf(s);
    const before = bookCount(s, c).all;
    c.seen.h = [...HAZARDS];
    expect(pageDone(s, c, 'h')).toBe(true);
    c.seen.h.push('puddle');
    expect(entries(s, c, 'h').map((e) => e.id)).toEqual([...HAZARDS, 'puddle']);
    expect(pageDone(s, c, 'h')).toBe(true);
    expect(bookCount(s, c).all).toBe(before + 1);
  });

  it('counts what a fresh save starts with: the scooter, the bare head and back, the first paint', () => {
    const s = fresh();
    const c = colOf(s);
    const { n, all } = bookCount(s, c);
    expect(n).toBe(4);
    expect(all).toBe(RIVALS.length + SEASON_RIDES + WEAPONS.length + HAZARDS.length + MUTATORS.length + 20 + 15 + 8);
  });

  it('pays a finished page once, and not before it is finished', () => {
    const s = fresh();
    const c = colOf(s);
    expect(pageDone(s, c, 't')).toBe(false);
    expect(claimPage(s, c, 't')).toBe(false);
    see(c, 't', MUTATORS);
    expect(claimPage(s, c, 't')).toBe(true);
    expect(claimPage(s, c, 't')).toBe(false);
    const prize = PAGE_PRIZE.t;
    if (typeof prize === 'number') throw new Error('themes give a look');
    expect(owns(s, prize)).toBe(true);
    see(c, 'w', ['pan', 'bat', 'oil']);
    expect(claimPage(s, c, 'w')).toBe(false); // §3.3.120: the S12 four are on the page too
    see(c, 'w', ['noodle', 'chicken', 'cone', 'foam']);
    const show = s.show;
    expect(claimPage(s, c, 'w')).toBe(true);
    expect(s.show).toBe(show + (PAGE_PRIZE.w as number));
  });

  it('asks for no look that only a level, a sponsor or the league gives, and a page finished before those came stays finished and paid (G04)', () => {
    const s = fresh();
    const c = colOf(s);
    s.hat.owned = Array.from({ length: LEVEL_HATS[0] }, (_, i) => i);
    expect(pageDone(s, c, 'hat')).toBe(true);
    const { n, all } = bookCount(s, c);
    expect(claimPage(s, c, 'hat')).toBe(true);
    const paid = JSON.stringify(s);
    s.hat.owned.push(...LEVEL_HATS, ...SPONSOR_HATS);
    s.paint.owned.push(...LEVEL_PAINTS, ...SPONSOR_PAINTS, ...LEAGUE_PAINTS);
    expect(bookCount(s, c)).toEqual({ n, all });
    expect(pageDone(s, c, 'hat')).toBe(true);
    expect(claimPage(s, c, 'hat')).toBe(false);
    s.hat.owned.length = LEVEL_HATS[0];
    s.paint.owned.length = 1;
    expect(JSON.stringify(s)).toBe(paid);
  });
});

describe('the tiered achievements', () => {
  it('make 40 with the first 17', () => {
    expect(ACH_IDS.length + ACH2_IDS.length).toBe(40);
    expect(achTotal()).toBe(ACH_ALL);
    expect(new Set(ACH2_IDS).size).toBe(ACH2_IDS.length);
    for (const t of TRACKS) expect(t.pay.length).toBe(t.steps.length);
  });

  it("award each tier once, in show money, with the last tier's look", () => {
    const s = fresh();
    const c = colOf(s);
    s.life.kos = 2500;
    const show = s.show;
    const won = unlock2(s, c, { n: 0, all: 100 });
    expect(won.map((w) => w.id)).toEqual(['kos1', 'kos2', 'kos3']);
    expect(s.show).toBe(show + 2500 + 5000 + 10000);
    expect(won[2].look).toEqual(ASTRO);
    expect(owns(s, ASTRO)).toBe(true);
    expect(unlock2(s, c, { n: 0, all: 100 })).toEqual([]);
  });

  it('end within three rebuilds of play, the book apart (T07, §3.3.127)', () => {
    const last = Object.fromEntries(TRACKS.map((t) => [t.id, t.steps[t.steps.length - 1]]));
    // the slowest of scripts/career.ts' three careers at its third rebuild
    const slowest = { kos: 2535, wins: 92, races: 311, near: 967, shoves: 481, tasks: 33, falls: 1031 };
    for (const [k, v] of Object.entries(slowest)) expect(last[k]).toBeLessThanOrEqual(v);
    expect(last.book).toBe(0);
  });

  it("read the book's total as the last collector tier's target", () => {
    const book = TRACKS.find((t) => t.id === 'book')!;
    expect(target(book, 0, 99)).toBe(25);
    expect(target(book, 2, 99)).toBe(99);
    const s = fresh();
    const c = colOf(s);
    expect(unlock2(s, c, { n: 99, all: 99 }).map((w) => w.id)).toEqual(['book1', 'book2', 'book3']);
  });
});

describe('a finished race counts for the collection', () => {
  const now = Date.UTC(2026, 11, 9, 12);

  it('marks the riders, weapons and hazards met', () => {
    const w = new World({ seed: 7 });
    const met = metIn(w);
    expect(met.r.length).toBeGreaterThan(0);
    expect(met.r).not.toContain('you');
    for (const id of met.r) expect(RIVALS).toContain(id);
    for (const id of met.h) expect(HAZARDS).toContain(id);
    for (const id of met.w) expect(WEAPONS).toContain(id);
  });

  it("tells a boss' cones from oil, and counts the road works' cones (§3.3.120)", () => {
    const w = new World({ seed: 7 });
    w.road.works.length = 0;
    w.slicks.length = 0;
    w.pickups.length = 0;
    for (const x of w.riders) x.weapon = null;
    expect(metIn(w).h).not.toContain('cones');
    w.slicks.push({ id: w.nextId++, x: 0, z: 200, by: 1, t: 100, cone: true });
    expect(metIn(w).h).toContain('cones');
    expect(metIn(w).h).not.toContain('oil');
    w.slicks.push({ id: w.nextId++, x: 0, z: 210, by: 1, t: 100 });
    expect(metIn(w).h).toContain('oil');
  });

  it('keeps the S12 weapons an old save already met (§3.3.120)', () => {
    const s = fresh();
    const c = colOf(s);
    see(c, 'w', ['chicken', 'foam']);
    const got = entries(s, c, 'w')
      .filter((e) => e.got)
      .map((e) => e.id);
    expect(got).toEqual(['chicken', 'foam']);
  });

  it('counts a cup race into the profile, the counts, the week and the book; side races skip the profile', () => {
    events.length = 0;
    const s = fresh();
    const w = new World({ seed: 7 });
    tallyRace(s, w, 3, undefined, now);
    const c = colOf(s, now);
    expect(c.n.falls).toBe(3);
    expect(c.seen.r.length).toBeGreaterThan(0);
    expect(s.prof).toEqual(fresh().prof);
  });

  it('notes the theme ridden on a free race, and its week task', () => {
    events.length = 0;
    const s = fresh();
    const m = weeklyMutator(now);
    const w = new World({ seed: 7, mutator: m });
    for (let i = 0; i < 3; i++) tallyRace(s, w, 0, undefined, now);
    const c = colOf(s, now);
    expect(c.seen.t).toEqual([m]);
    expect(weekRows(c.wk).find((r) => r.kind === 'theme')?.done).toBe(true);
    expect(events.filter((e) => e.name === 'week_done' && e.data?.kind === 'theme')).toHaveLength(1);
    expect(c.n.tasks).toBeGreaterThanOrEqual(1);
  });
});
