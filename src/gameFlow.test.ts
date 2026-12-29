import { describe, expect, it, vi } from 'vitest';
import { GameFlow, MOVES, OVER_ON } from './gameFlow';
import { facts } from './health';
import type { World } from './sim/world';

describe('GameFlow', () => {
  it('moves only along the table, and says each move', () => {
    const f = new GameFlow();
    const seen: string[] = [];
    f.onScreen = (s) => seen.push(s);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(f.go('results')).toBe(false); // the title card has no results
    expect(f.screen).toBe('title');
    expect(f.go('race')).toBe(true);
    expect(f.go('race')).toBe(true); // a restart
    expect(f.go('results')).toBe(true);
    expect(f.go('title')).toBe(true);
    expect(f.go('title')).toBe(false);
    expect(seen).toEqual(['race', 'race', 'results', 'title']);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('has a way out of every screen', () => {
    for (const to of Object.values(MOVES)) expect(to.length).toBeGreaterThan(0);
  });

  it('puts one thing at a time over a screen, only where it can stand, and drops it on a move', () => {
    const f = new GameFlow();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(f.enter('podium')).toBe(false); // no podium over the title card
    expect(f.enter('launch')).toBe(true);
    expect(f.enter('garage')).toBe(false); // launch mode is up
    f.leave('garage'); // not the one up: nothing
    expect(f.over).toBe('launch');
    expect(facts.over).toBe('launch'); // §3.3.268: for session_end
    f.leave('launch');
    expect(f.enter('garage')).toBe(true);
    f.go('race'); // the garage went with the title card
    expect(f.over).toBeNull();
    expect(facts).not.toHaveProperty('over');
    expect(f.enter('garage')).toBe(false); // never over a race
    f.go('results');
    expect(f.enter('replay')).toBe(true);
    f.leave('replay');
    expect(facts).not.toHaveProperty('over');
    expect(f.enter('podium')).toBe(true);
    f.leave('podium');
    expect(f.enter('garage')).toBe(true); // the results' garage, and the stop before the next race
    expect(warn).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });

  it('stands nothing over a race', () => {
    for (const on of Object.values(OVER_ON)) expect(on).not.toContain('race');
  });

  it('counts shifts and free races, each its own seed', () => {
    const f = new GameFlow();
    expect(f.lineUp(500)).toEqual({ chase: false, free: null, daily: false, n: 0, length: 500 });
    f.pick('shift');
    expect(f.lineUp().n).toBe(1);
    f.again(true);
    expect(f.lineUp().n).toBe(2);
    expect(f.shifts).toBe(2);
    f.again(false); // a shift's "again" is the cup's next race
    expect(f.kind).toBe('cup');
    expect(f.side).toBe(false);
  });

  it('keeps a daily or a free race on "again", and goes home to the cup', () => {
    const f = new GameFlow();
    f.pick('daily');
    f.again(false);
    expect(f.daily && f.side).toBe(true);
    f.home();
    expect(f.kind).toBe('cup');
    expect(f.free).toBeNull();
  });

  it('pauses only in a race, and reports only a change', () => {
    const f = new GameFlow();
    expect(f.pause(true)).toBe(false);
    f.go('race');
    expect(f.pause(true)).toBe(true);
    expect(f.pause(true)).toBe(false);
    expect(f.stopped).toBe(true);
    f.pause(false);
    f.hostPaused = true;
    expect(f.stopped).toBe(true);
  });

  it('settles a race once', () => {
    const f = new GameFlow();
    const a = {} as World;
    const b = {} as World;
    expect(f.settle(a)).toBe(true);
    expect(f.settle(a)).toBe(false);
    expect(f.settle(b)).toBe(true);
  });
});
