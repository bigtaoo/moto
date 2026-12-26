// P15: the "what's new" list, and what its page draws of it.
import { beforeAll, describe, expect, it } from 'vitest';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import { CODES } from '../../i18n';
import { GEAR } from '../../i18n/talk.en';
import { SHELLS } from '../../lab/core/registry';
import { NEWS_N } from '../../lab/core/doors';
import { parseSave, type Save } from '../../meta';
import { NEW_ARMS } from '../../sim/arms';
import { VEHICLES } from '../../sim/ladder';
import { NEW_ROADS, OLD_ROADS } from '../../sim/roads';
import { NEWS } from './newsList';
import { named, newsBody, opensAt, row } from './newsPage';

const at = (races: number, reborn = 0): Save => {
  const s = parseSave(null);
  s.races = races;
  s.reborn = reborn;
  return s;
};
const all = NEWS.flatMap((v) => v.news);
const goods = all.flatMap((x) => ('goods' in x && x.goods ? [x.goods] : []));

beforeAll(async () => {
  await Promise.all([...SHELLS.map((s) => loadWords(s.id)), loadLate()]);
});

describe('the news list', () => {
  it('is newest first, and the dot knows its newest', () => {
    expect(NEWS[0].n).toBe(NEWS_N);
    for (let i = 1; i < NEWS.length; i++) expect(NEWS[i].n).toBeLessThan(NEWS[i - 1].n);
  });

  it('names each thing once in a version', () => {
    for (const v of NEWS) expect(new Set(v.news.map((x) => x.id)).size).toBe(v.news.length);
  });

  it('sends nobody to a department without a page', () => {
    for (const x of all) {
      const to = 'dept' in x ? x.dept : x.go;
      if (to) expect(SHELLS.find((s) => s.id === to)?.page, x.id).toBeTruthy();
    }
  });

  it('has every department that has a door, and the ones without are none of its business', () => {
    const doors = SHELLS.filter((s) => s.page && s.id !== 'lobby' && s.id !== 'core').map((s) => s.id);
    expect(new Set(all.flatMap((x) => ('dept' in x ? [x.dept] : [])))).toEqual(new Set(doors));
  });

  it('has all five weapons and roads, and every ride but the one past class SS', () => {
    const ids = <K extends string>(k: K) => goods.flatMap((g) => (k in g ? (g as Record<K, unknown[]>)[k] : []));
    expect(ids('arms')).toEqual(Object.keys(NEW_ARMS));
    expect(ids('roads')).toEqual(NEW_ROADS.map((_, i) => OLD_ROADS + i));
    const rides = VEHICLES.flatMap((v, i) => (v.cls !== undefined && v.cls <= 5 ? [i] : []));
    expect(ids('rides')).toEqual(rides);
  });
});

describe('the rows of P15b', () => {
  const NEW = ['back', 'odds', 'power', 'many', 'data'];

  it('are open to everybody who can see the page, and only the odds have somewhere to go', () => {
    const rows = NEW.map((id) => row(all.find((x) => x.id === id)!, at(4), GEAR));
    expect(rows.every((r) => r.open)).toBe(true);
    expect(rows.filter((r) => r.html.includes('<button')).map((r) => r.id)).toEqual(['odds']);
    expect(rows[1].html).toContain('data-go="box"');
  });

  it('name the way to the data page as its buttons do, in every language', async () => {
    for (const c of CODES) {
      const lobby = (await import(`../../i18n/lab/lobby/${c}.lobby.ts`)).WORDS as Record<string, string>;
      const about = (await import(`../../i18n/about/${c}.about.ts`)).ABOUT as Record<string, string>;
      const words = Object.values(await import(`../../i18n/${c}.ts`))[0] as Record<string, string>;
      for (const name of [words.settings, words.moreOpts, about.about]) expect(lobby.nwDataIs, c).toContain(name);
      expect(lobby.nwData, c).toBe(about.dtTitle);
    }
  });
});

describe('the news page', () => {
  it('gives an open department a button, and a shut one the race that opens it and none', () => {
    const arch = all.find((x) => x.id === 'archive')!;
    const hunt = all.find((x) => x.id === 'hunt')!;
    const s = at(20);
    expect(row(arch, s, GEAR)).toMatchObject({ open: true });
    expect(row(arch, s, GEAR).html).toContain('data-go="archive"');
    const shut = row(hunt, s, GEAR);
    expect(shut.open).toBe(false);
    expect(shut.html).not.toContain('<button');
    expect(shut.html).toContain('Opens at race 60');
    expect(row(hunt, at(60), GEAR).open).toBe(true);
  });

  it('says what opens every department that is shut to a career of four races', () => {
    const s = at(4);
    for (const x of all) {
      if (!('dept' in x)) continue;
      const r = row(x, s, GEAR);
      expect(r.html.includes('<button'), x.id).toBe(r.open);
      expect(r.html.includes('nwwhen'), x.id).toBe(!r.open);
      expect(opensAt(x.dept)).toMatch(/\d/);
    }
    expect(opensAt('licence')).toBe('Opens in season 2');
    expect(opensAt('train')).toBe('Opens at archive level 10');
  });

  it('puts what is open first, and leaves out a heading with nothing under it', () => {
    const html = newsBody(at(20), GEAR);
    expect(html.indexOf('Open to you now')).toBeLessThan(html.indexOf('data-news="archive"'));
    expect(html.indexOf('data-news="archive"')).toBeLessThan(html.indexOf('Still to come'));
    expect(html.indexOf('Still to come')).toBeLessThan(html.indexOf('data-news="hunt"'));
    expect(html).not.toMatch(/undefined|NaN|null/);
  });

  it('names the goods with the class each comes with, and does without the weapons it has no names for', () => {
    const arms = goods.find((g) => 'arms' in g)!;
    expect(named(arms, GEAR).map((g) => g.cls)).toEqual([1, 2, 3, 4, 5]);
    expect(named(arms, null)).toEqual([]);
    expect(named(goods.find((g) => 'roads' in g)!, null).map((g) => g.cls)).toEqual([1, 2, 3, 4, 5]);
    expect(newsBody(at(20), null)).toContain('data-news="arms"');
  });
});
