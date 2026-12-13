import { describe, expect, it, vi } from 'vitest';
import { parseSave } from './meta';

/** What reached the host: every change is stored at once. */
const host = vi.hoisted(() => ({ saved: [] as string[] }));
vi.mock('./saveStore', async (orig) => {
  const m = await orig<typeof import('./saveStore')>();
  const store = new m.SaveStore();
  store.write = (json: string) => {
    host.saved.push(json);
  };
  return { ...m, store };
});
vi.mock('./platform', async (orig) => ({
  ...(await orig<typeof import('./platform')>()),
  track: () => {},
}));

const { changeMore } = await import('./settingsMore');

describe('second settings page (S11)', () => {
  it('stores each change', () => {
    const s = parseSave(null);
    host.saved.length = 0;
    changeMore.vol(s, 'music', 0.3);
    changeMore.vol(s, 'sfx', 0);
    changeMore.cb(s, true);
    changeMore.keys(s, 1);
    changeMore.fullscreen(s, true);
    expect([s.musicVol, s.sfxVol, s.cb, s.keys]).toEqual([0.3, 0, true, 1]);
    expect(host.saved.length).toBe(5);
    const back = parseSave(host.saved[4]);
    expect([back.musicVol, back.sfxVol, back.cb, back.keys]).toEqual([0.3, 0, true, 1]);
  });

  it('a wipe drops the progress and keeps the settings and the player id', () => {
    const s = parseSave(null);
    s.races = 12;
    s.cash = 4560;
    s.musicVol = 0.3;
    s.lang = 'de';
    s.cb = true;
    const fresh = changeMore.wipe(s);
    expect([fresh.races, fresh.cash]).toEqual([0, 0]);
    expect([fresh.musicVol, fresh.lang, fresh.cb, fresh.uid]).toEqual([0.3, 'de', true, s.uid]);
    expect(parseSave(host.saved[host.saved.length - 1]).races).toBe(0);
  });
});
