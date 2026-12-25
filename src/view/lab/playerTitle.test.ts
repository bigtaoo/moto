// §3.3.210: the title of the sixtieth level stands beside the player's own name, on the league's board and on the
// profile, and nobody below it has one.
import { beforeAll, describe, expect, it } from 'vitest';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import { totalTo } from '../../lab/archive/road';
import { parseSave, type Save } from '../../meta';
import { profileHtml } from '../profilePage';
import { boardHtml } from './leaguePage';
import { loadTitle, titleOf } from './playerTitle';

const at = (lv: number): Save => {
  const s = parseSave(null);
  s.lab.archive = { xp: totalTo(lv), got: lv };
  return s;
};
const lines = (): Parameters<typeof boardHtml>[0] =>
  [1, 2, 3].map((place) => ({
    place,
    pts: 9 - place,
    up: 0,
    dummy: place === 2 ? null : { lab: 0, no: place },
  })) as never;

beforeAll(async () => {
  await Promise.all([loadWords('archive'), loadWords('league'), loadLate()]);
});

describe('the title', () => {
  it('starts at sixty, with a star more every ten levels', () => {
    const stars = (lv: number) => titleOf(at(lv)).split('<svg').length - 1;
    expect(titleOf(at(59))).toBe('');
    expect(titleOf(at(60))).toContain('Crash Legend');
    expect([stars(60), stars(69), stars(70), stars(400)]).toEqual([1, 1, 2, 10]);
  });

  it('is on the player’s own line of the league’s board and on nobody else’s', () => {
    const html = boardHtml(lines(), 0, true, titleOf(at(60)));
    expect(html.split('Crash Legend')).toHaveLength(2);
    expect(html).toMatch(/class="me"[\s\S]*?<small[^>]*>Crash Legend/);
    expect(boardHtml(lines(), 0, true, titleOf(at(59)))).not.toContain('<small');
  });

  it('is a sponsor’s face at the tenth level of reputation, after the archive’s (§3.3.217)', async () => {
    const done = (n: number, lv = 1): Save => {
      const s = at(lv);
      s.lab.sponsor = { done: [0, n] };
      return s;
    };
    expect(await loadTitle(done(54))).toBe(false);
    expect(titleOf(done(54))).toBe('');
    expect(await loadTitle(done(55))).toBe(true);
    expect(titleOf(done(55))).toBe('The face of Klonk Helmets');
    expect(profileHtml(done(55))).toContain('The face of Klonk Helmets');
    expect(titleOf(done(55, 60))).toContain('Crash Legend');
    expect(profileHtml(done(55, 60))).toMatch(/Crash Legend[\s\S]*<br>The face of Klonk Helmets/);
  });

  it('heads the profile, and leaves it as it was below sixty', () => {
    expect(profileHtml(at(60)).indexOf('Crash Legend')).toBeLessThan(90);
    expect(profileHtml(at(59))).not.toContain('metitle');
    expect(profileHtml(at(59)).split('class="tl"')).toHaveLength(profileHtml(at(60)).split('class="tl').length - 1);
  });

  it('fetches its words for those who have it only', async () => {
    expect(await loadTitle(at(59))).toBe(false);
    expect(await loadTitle(at(60))).toBe(true);
  });
});
