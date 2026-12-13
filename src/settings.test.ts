// T03 (§3.3.119): the pause menu's switches (src/settings.ts) had no test: each one sets its field, stores the
// save once and sends one settings_changed with what the player sees (on is on, whatever the field says).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave } from './meta';

const host = vi.hoisted(() => ({ saved: 0, events: [] as { name: string; data?: unknown }[] }));
vi.mock('./saveStore', async (orig) => {
  const m = await orig<typeof import('./saveStore')>();
  const store = new m.SaveStore();
  store.write = () => {
    host.saved++;
  };
  return { ...m, store };
});
vi.mock('./funnel', () => ({ event: (name: string, data?: unknown) => host.events.push({ name, data }) }));

const { change } = await import('./settings');

beforeEach(() => {
  host.saved = 0;
  host.events.length = 0;
});

describe('settings', () => {
  it('flips each switch, keeps the save and reports the switch as the player sees it', () => {
    const s = parseSave(null);
    change.sound(s, false);
    change.music(s, false);
    change.sfx(s, false);
    change.haptics(s, false);
    change.shake(s, false);
    expect([s.muted, s.musicOff, s.sfxOff, s.hapticsOff, s.calm]).toEqual([true, true, true, true, true]);
    expect(host.saved).toBe(5);
    expect(host.events.map((e) => e.data)).toEqual([
      { setting: 'sound', value: false },
      { setting: 'music', value: false },
      { setting: 'sfx', value: false },
      { setting: 'haptics', value: false },
      { setting: 'shake', value: false },
    ]);
    change.sound(s, true);
    expect(s.muted).toBe(false);
    expect(host.events.every((e) => e.name === 'settings_changed')).toBe(true);
  });

  it('keeps the quality and the language, and reports the platform language as auto', () => {
    const s = parseSave(null);
    change.quality(s, 'low');
    change.lang(s, 'de');
    change.lang(s, null);
    expect(s.quality).toBe('low');
    expect(s.lang).toBeNull();
    expect(host.saved).toBe(3);
    expect(host.events.map((e) => e.data)).toEqual([
      { setting: 'quality', value: 'low' },
      { setting: 'lang', value: 'de' },
      { setting: 'lang', value: 'auto' },
    ]);
  });
});
