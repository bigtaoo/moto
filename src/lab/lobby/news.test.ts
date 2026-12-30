// P15: who has news to read, and when the dot goes.
import { describe, expect, it } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { NEWS_N, newsRead, newsWaits, readNews } from '../core/doors';
import { hasPart, part } from '../core/state';
import { LOBBY_AT, OLD_FROM } from '../../opens';
import { rules } from './rules';

/** A career of `races`, `played` of them before the lab, that has just been in the lobby for the first time. */
const career = (races: number, played: number): Save => {
  const s = parseSave(null);
  s.races = races;
  part(s, 'lobby');
  rules.first?.(s, played);
  return s;
};
const back = (s: Save): Save => parseSave(JSON.stringify(s));
const withNews = (news: unknown): Save => parseSave(JSON.stringify({ v: 7, races: 9, lab: { lobby: { news } } }));

describe('the news dot', () => {
  it('is on for a career older than the lab', () => {
    expect(newsWaits(career(120, 120))).toBe(true);
    expect(newsWaits(career(OLD_FROM, OLD_FROM))).toBe(true);
  });

  it('is off for a new player, and for one who had hardly begun', () => {
    expect(newsWaits(career(LOBBY_AT, 0))).toBe(false);
    expect(newsWaits(career(OLD_FROM, OLD_FROM - 1))).toBe(false);
  });

  it('is on for that player too when the next version comes', () => {
    const s = career(LOBBY_AT, 0);
    expect(newsRead(s)).toBe(NEWS_N);
    part(s, 'lobby').news = NEWS_N - 1; // what a version later reads as
    expect(newsWaits(s)).toBe(true);
  });

  it('goes once the page was read, and stays gone in the save', () => {
    const s = career(120, 120);
    expect(readNews(s)).toBe(true);
    expect(newsWaits(back(s))).toBe(false);
    expect(readNews(s)).toBe(false);
  });

  it('is on for a save with a lobby and no such field, or a broken one', () => {
    for (const news of [undefined, null, 'x', -1, Number.NaN, {}, []]) {
      expect(newsRead(withNews(news))).toBe(0);
      expect(newsWaits(withNews(news))).toBe(true);
    }
    expect(newsWaits(withNews(NEWS_N + 5))).toBe(false); // from a newer version
  });

  it('does not make the lobby its part of the save', () => {
    const s = parseSave(null);
    s.races = 120;
    expect(newsWaits(s)).toBe(false);
    expect(readNews(s)).toBe(false);
    expect(hasPart(s, 'lobby')).toBe(false);
  });
});
