// T03 (§3.3.119): one race's objects and its 30 Hz tick (src/app/race.ts), which had no test. The world, the
// recorder, the flow and the coaches are the real ones; what draws (the race view, the HUD, the rivals'
// talk) is a stand-in. What is checked: a build lines the race up from the save and the flow, the tick feeds
// the world the player's input (or the bot's) and none once the race is over, the race's end is heard once,
// and an event that throws in the reaction does not stop the tick.
import '../sim/classParts'; // the class rules, which come with the lab (classSlot.ts)
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../meta';
import type { RallyRide } from '../free';
import { GameFlow } from '../gameFlow';
import { SlapCoach, StartCoach } from '../coach';
import { CHASE, TICK_HZ } from '../sim/config';
import { hashState } from '../sim/hash';
import type { Hud } from '../view/hud';
import type { Controls } from '../view/input';
import type { Stage } from '../view/stage';

const h = vi.hoisted(() => ({
  views: 0,
  disposed: 0,
  loads: [] as string[],
  beeps: 0,
  steps: [] as string[],
  throwOn: '' as string,
}));

vi.mock('../view/scene', () => ({
  RaceView: class {
    entrance = false;
    gear = null;
    note() {}
    constructor() {
      h.views++;
    }
    dispose() {
      h.disposed++;
    }
  },
}));
vi.mock('../view/rivalsLoad', () => ({ rivals: () => null }));
vi.mock('../view/react', () => ({
  react: (e: { type: string }) => {
    if (e.type === h.throwOn) throw new Error(`react ${e.type}`);
  },
}));
vi.mock('../view/audio', () => ({
  sfx: {
    beep: () => {
      h.beeps++;
    },
  },
}));
vi.mock('../funnel', () => ({ tutorialStep: (s: string) => h.steps.push(s) }));
vi.mock('../lazy', () => ({
  load: (what: string, imp: () => unknown) => {
    if (what.startsWith('late.')) return imp(); // the late words are the real ones
    h.loads.push(what);
    return Promise.resolve(null);
  },
}));

import { RaceRun, botHook, ghostHook } from './race';
import { botInput } from '../sim/bot';
import { netOpts } from '../net/opts';
import { seatRider } from '../sim/seats';
import { me } from '../view/me';
import { labHook } from '../raceOpts';
import { loadLate, tl } from '../i18n/late';

function hud() {
  const log: string[] = [];
  const hud = {
    log,
    tags: {},
    results: { hide: () => log.push('hide') },
    setup: () => log.push('setup'),
    setLeague: (text: string, extra: string) => log.push(`league:${text}|${extra}`),
    setNemesis: (_n: unknown, name: string) => log.push(`nemesis:${name}`),
    flash: (text: string, kind: string) => log.push(`flash:${text}:${kind}`),
  };
  return hud;
}

/** The pad as the test holds it: every field settable (the real one has getters). */
function controls() {
  return {
    targetX: null as number | null,
    steer: 0,
    brake: false,
    attack: false,
    charge: false,
    taunt: false,
    reset() {},
  };
}

function make(save: Save, bot = false) {
  const flow = new GameFlow();
  flow.screen = 'race';
  const c = controls();
  const hd = hud();
  let overs = 0;
  const run = new RaceRun(
    {
      stage: () => ({}) as Stage,
      hud: hd as unknown as Hud,
      controls: c as unknown as Controls,
      flow,
      coach: new SlapCoach(() => {}),
      startCoach: new StartCoach(() => {}),
      bot,
      len: 300,
      over: () => {
        overs++;
      },
    },
    0,
  );
  run.build(save);
  return { run, flow, c, hud: hd, overs: () => overs };
}

/** One tick of the race and the picture with it, as the director runs them with no hitstop or slow motion. */
const step = (run: RaceRun) => {
  run.tick();
  while (run.pending > 0) run.show();
};

/** Tick until the countdown is through. */
const toGo = (run: RaceRun) => {
  for (let i = 0; i < 20 * TICK_HZ && run.world.countdown > 0; i++) step(run);
};

beforeEach(() => {
  h.views = 0;
  h.disposed = 0;
  h.loads = [];
  h.beeps = 0;
  h.steps = [];
  h.throwOn = '';
  for (const k of Object.keys(ghostHook)) delete (ghostHook as Record<string, unknown>)[k];
});

describe('RaceRun', () => {
  it('builds a cup race from the save: the league pill, no ghost, and a rebuild drops the old view', () => {
    const save = parseSave(null);
    const { run, hud } = make(save);
    expect(h.views).toBe(1);
    expect(run.world.chase).toBe(false);
    expect(run.ghost).toBeNull();
    expect(hud.log).toContain('setup');
    expect(hud.log).toContain('hide');
    expect(hud.log.find((l) => l.startsWith('league:'))).toBeTruthy();
    expect(h.loads).not.toContain('ghostRun'); // a rookie has no free race to ride a ghost in
    run.build(save);
    expect(h.views).toBe(2);
    expect(h.disposed).toBe(1);
  });

  it('beeps each second of the countdown once, then feeds the player input into the world', () => {
    const { run, c, hud } = make(parseSave(null));
    toGo(run);
    const counts = hud.log.filter((l) => l.endsWith(':count'));
    expect(counts.length).toBeGreaterThanOrEqual(2);
    expect(new Set(counts).size).toBe(counts.length);
    expect(h.beeps).toBe(counts.length);
    c.steer = 1;
    c.targetX = 0.123456;
    c.attack = true;
    step(run);
    expect(run.world.input.steer).toBe(1);
    expect(run.world.input.targetX).toBe(0.12); // whole centimetres, as a ghost's rows keep them
    expect(c.attack).toBe(false); // taken, and held in the buffer
    expect(h.steps).toContain('steer');
  });

  it('feeds nothing once the screen has moved on: a finger left down does not steer the results', () => {
    const { run, flow, c } = make(parseSave(null));
    toGo(run);
    c.steer = -1;
    c.targetX = 0.5;
    c.brake = true;
    flow.screen = 'results';
    step(run);
    expect(run.world.input.steer).toBe(0);
    expect(run.world.input.targetX).toBeNull();
    expect(run.world.input.brake).toBe(false);
  });

  it('a bot race ends, the end is heard once, and a reaction that throws does not stop the tick', () => {
    vi.useFakeTimers();
    try {
      h.throwOn = 'crash';
      botHook.ride = botInput; // as a ?bot boot does (§3.3.262)
      const { run, overs } = make(parseSave(null), true);
      for (let i = 0; i < 400 * TICK_HZ && overs() === 0; i++) step(run);
      expect(overs()).toBe(1);
      for (let i = 0; i < 30; i++) step(run);
      expect(overs()).toBe(1);
      expect(run.world.events.length).toBe(0); // all taken off and handled, the thrown one too
      expect(() => vi.runAllTimers()).not.toThrow(/react (?!crash)/);
    } finally {
      vi.useRealTimers();
    }
  });

  // §3.3.138: a hitstop or a slow-motion beat holds the picture back, never the race
  it('the picture runs the race the race ran: held back and caught up, it is the same race tick for tick', () => {
    const { run, c } = make(parseSave(null));
    toGo(run);
    for (let i = 0; i < 300; i++) {
      c.steer = i % 40 < 20 ? 1 : -1;
      c.attack = i % 25 === 0;
      run.tick();
      // the picture stands still for a while now and then, as in a hitstop, and catches up after
      if (i % 50 < 40) while (run.pending > 0) run.show();
    }
    expect(run.live.tick - run.world.tick).toBe(run.pending);
    while (run.pending > 0) run.show();
    expect(run.world.tick).toBe(run.live.tick);
    expect(hashState(run.world)).toBe(hashState(run.live));
  });

  // T16 (§3.3.141): a multiplayer race is built from the relay's start alone, and "mine" is the local seat's
  it('builds a multiplayer race for a seat: me is that seat, the hands feed its input, and the picture plays', () => {
    const { run, c, hud } = make(parseSave(null));
    hud.log.length = 0;
    run.buildNet(parseSave(null), netOpts({ seed: 4242, humans: [0, 1] }, 300), 1);
    expect(h.disposed).toBe(1);
    expect(run.world.seatCount).toBe(2);
    expect(me()).toBe(seatRider(run.world, 1).id);
    expect(me()).not.toBe(0);
    expect(hud.log).toContain('setup');
    expect(run.recorder).toBeTruthy();
    const inp = run.world.seat(1).input;
    c.steer = 1;
    c.attack = true;
    run.hands(inp, true);
    expect(inp.steer).toBe(1);
    expect(inp.attack).toBe(true);
    expect(c.attack).toBe(false);
    run.swung(false);
    run.hands(inp, true);
    expect(inp.attack).toBe(true); // still held
    run.swung(true);
    run.hands(inp, true);
    expect(inp.attack).toBe(false);
    c.taunt = true;
    run.hands(inp, false); // off the race: nothing steers, nothing slaps
    expect(inp.steer).toBe(0);
    expect(inp.targetX).toBeNull();
    for (let i = 0; i < 4 * TICK_HZ; i++) run.play();
    expect(run.world.tick).toBe(4 * TICK_HZ);
    expect(run.world.events.length).toBe(0);
    run.build(parseSave(null));
    expect(me()).toBe(0); // a single-player race is rider 0's again
  });

  it('G19: a tower floor has its condition under its name, and the plate counts with the race it is shown', () => {
    const { run, flow, hud } = make(parseSave(null), true);
    const rally: RallyRide = {
      name: 'Floor 9',
      rule: 'Knock down 2',
      opts: () => ({ div: 0, seed: 9, length: 300 }),
      done: () => {},
      again: () => {},
      note: (e) => e.type === 'crash',
    };
    flow.free = { div: 0, tier: 0, stake: 0, rally };
    hud.log.length = 0;
    run.build(parseSave(null));
    expect(hud.log).toContain('league:Floor 9|Knock down 2');
    const told = () => hud.log.filter((l) => l === 'league:Floor 9|undefined').length;
    for (let i = 0; i < 120 * TICK_HZ && told() === 0; i++) step(run);
    expect(told()).toBeGreaterThan(0);
    // a stage with no condition says where it is ridden, as a rally's always has
    flow.free = { div: 0, tier: 0, stake: 0, rally: { ...rally, rule: undefined, note: undefined } };
    run.build(parseSave(null));
    expect(hud.log.filter((l) => /^league:.+ · Floor 9\|$/.test(l))).toHaveLength(1);
  });

  it('a free race (or the daily) asks the ghost hook for its ghost, and a veteran fetches the ghost chunk', () => {
    const save = parseSave(JSON.stringify({ races: CHASE.unlock + 2, cash: 5000 }));
    const made: boolean[] = [];
    ghostHook.make = (_run, _opts, daily) => {
      made.push(daily);
      return { tick() {}, frame() {}, dispose() {} };
    };
    const flow = new GameFlow();
    flow.screen = 'race';
    flow.pick('daily');
    const run = new RaceRun(
      {
        stage: () => ({}) as Stage,
        hud: hud() as unknown as Hud,
        controls: controls() as unknown as Controls,
        flow,
        coach: new SlapCoach(() => {}),
        startCoach: new StartCoach(() => {}),
        bot: false,
        over: () => {},
      },
      0,
    );
    run.build(save);
    expect(made).toEqual([true]);
    expect(run.ghost).not.toBeNull();
    expect(h.loads).toContain('ghostRun');
  });

  // G18b: what the pill over the countdown says of a licence class's rules (src/names.ts ruleLine cuts it short)
  it('names the class rules before the race they change, and the prize only where it is paid', async () => {
    await loadLate();
    expect(tl('ruleWrong')).not.toBe('');
    /** The rules' half of the pill, for race `race` of a four-race cup in class `cls`. */
    const pill = (cls: number, race: number, lineUp?: (f: GameFlow) => void): string => {
      labHook.block = () => ({ cls });
      try {
        const save = parseSave(JSON.stringify({ v: 7, races: 60, tier: 1, reborn: cls, cash: 9999 }));
        save.cup.race = race;
        save.cup.of = 4;
        const { run, flow, hud } = make(save);
        if (lineUp) {
          lineUp(flow);
          run.build(save);
        }
        const last = hud.log.filter((l) => l.startsWith('league:')).pop() ?? '';
        return last.slice(last.indexOf('|') + 1);
      } finally {
        labHook.block = undefined;
      }
    };
    const head = (key: 'ruleTwin' | 'ruleWrong' | 'ruleNight' | 'ruleRain') => tl(key).split(':')[0];
    expect(pill(0, 0)).toBe(''); // class D has no rule
    expect(pill(0, 3)).toContain('·'); // one boss, and the double points
    expect(pill(3, 0)).toBe('');
    expect(pill(3, 3)).toContain(head('ruleTwin'));
    expect(pill(4, 0)).toContain(tl('ruleHouse', { name: '' }).trim());
    expect(pill(4, 1)).not.toContain(tl('ruleHouse', { name: '' }).trim()); // the week's own race, which pays
    expect(pill(4, 1)).toContain('1.25');
    expect(pill(5, 0)).toBe(tl('ruleWrong'));
    const all = pill(6, 3);
    for (const k of ['ruleTwin', 'ruleWrong', 'ruleNight', 'ruleRain'] as const) expect(all).toContain(head(k));
    // the daily has the day's twist and nobody's boss
    expect(pill(6, 3, (f) => f.pick('daily'))).not.toContain(head('ruleTwin'));
  });

  // §3.3.209: a race built before the lab's rules were in is on a class-D road, and says so until it is built again
  it('is a bare race without the lab rules, and stale the moment they are there', () => {
    const save = parseSave(JSON.stringify({ v: 7, races: 60, tier: 1, reborn: 3 }));
    const { run } = make(save);
    expect(run.bare).toBe(true);
    expect(run.stale(save)).toBe(false); // nothing better to build it from yet
    try {
      labHook.block = () => null; // even rules that change nothing in it: it would be paid as a bare one
      expect(run.stale(save)).toBe(true);
      run.build(save);
      expect(run.bare).toBe(false);
      expect(run.stale(save)).toBe(false);
    } finally {
      labHook.block = undefined;
    }
    expect(make(parseSave(null)).run.bare).toBe(false); // a new player's is simply a race
  });
});
