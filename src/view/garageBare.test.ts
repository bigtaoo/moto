// X02: the garage of a player whose late words did not come, nor the English ones (src/i18n/late/bare.ts): it had
// tabs, headings and buttons with nothing on them. Every one says something now, in the player's language.
import { expect, it, vi } from 'vitest';
import { parseSave } from '../meta';
import { NATIVE, setLang, type Lang } from '../i18n';
import { lateReady, loadLate, tl } from '../i18n/late';
import { Garage } from './garageScreen';

// nothing comes, the words least of all: the models the shop also asks for would only arrive after the test is over
vi.mock('../lazy', async (real) => ({
  ...(await real<typeof import('../lazy')>()),
  load: () => Promise.resolve(null),
}));

/** The garage's card on `tab`, as far as a stand-in without a layout goes. */
function drawn(tab: string): string {
  const save = Object.assign(parseSave(null), { cash: 99_999, show: 9_999, races: 60, tier: 2, div: 3 });
  save.up.top = 2;
  const card = { innerHTML: '', querySelectorAll: () => [], querySelector: () => null };
  const g = Object.create(Garage.prototype) as { draw(): void };
  Object.assign(g, { save, tab, on: {}, el: { querySelector: () => card } });
  g.draw();
  return card.innerHTML;
}

/** What a player must be able to read: buttons, tabs, headings, names; a hint (`small`) may be missing. */
const LABELS = /<(button|h2|b|span|div)([^>]*)>(?:\s|<small[^>]*><\/small>)*<\/\1>/g;

it.each(Object.keys(NATIVE) as Lang[])(
  'no label of the garage is blank with neither chunk of words: %s',
  async (lang) => {
    setLang(lang);
    await loadLate();
    expect(lateReady()).toBe(false);
    for (const tab of ['up', 'rides', 'looks', 'pit']) {
      const html = drawn(tab);
      expect(html.length, tab).toBeGreaterThan(1500);
      const blank = [...html.matchAll(LABELS)].map((m) => m[0]);
      expect(blank, tab).toEqual([]);
      expect(html, tab).not.toMatch(/undefined|\{[a-z]\}/);
    }
    expect(tl('nextRace')).not.toBe('');
  },
);
