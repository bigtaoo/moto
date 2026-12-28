import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as C from './sim/config';
import * as L from './sim/ladder';
import { CUP_RACES } from './cup';
import { settleRace, type Settlement } from './career';
import { parseSave, type Save } from './meta';
import { World } from './sim/world';
import { LIMITS, parseBatch } from '../server/wire';

/**
 * Just enough page for the module to wire itself to. Everything telemetry reports is shaped in node --
 * the fields, the dedupe, the milestones -- but it reads a handful of page globals on the way, and
 * vitest runs in the node environment (doc 3.3.32). These are the whole list.
 */
Object.assign(globalThis, {
  // `documentElement` is i18n's, not telemetry's: vitest's workers share one global object, so a stub
  // thin enough for this file alone breaks whatever runs next in the same worker.
  document: { hidden: false, hasFocus: () => true, addEventListener: () => {}, documentElement: { lang: 'en' } },
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 2,
});

const host = vi.hoisted(() => ({
  sent: [] as { name: string; data: Record<string, unknown> }[],
  common: null as null | (() => Record<string, unknown>),
}));
vi.mock('./platform', () => ({
  track: (name: string, data?: Record<string, unknown>) => {
    host.sent.push({ name, data: data ?? {} });
  },
  setCommonFields: (f: () => Record<string, unknown>) => {
    host.common = f;
  },
  flushEarly: () => {},
  deviceType: () => 'desktop',
}));
vi.mock('./view/audio', () => ({ loadErrors: { n: 0 }, sfx: {} }));

const tele = await import('./telemetry');
const errs = await import('./errorReport');
const funnel = await import('./funnel');
const { labHook } = await import('./raceOpts');
const { facts } = await import('./health');
const { hearTaps, tapped } = await import('./trail');
hearTaps();
const { deviceInfo } = await import('./deviceInfo');

/** What the stage says of the picture (its `look`). */
const look = { p: {} as Record<string, number | boolean> };
const canvas = {
  width: 1280,
  height: 720,
  addEventListener: () => {},
} as unknown as HTMLCanvasElement;
const named = (name: string) => host.sent.filter((e) => e.name === name);
const one = (name: string) => {
  const es = named(name);
  expect(es.length, name).toBe(1);
  return es[0].data;
};

/** A race run to the finish by nobody: the fields are what is under test, not the riding. */
function raced(seed = 5): World {
  const w = new World({ seed });
  while (!w.over && w.tick < 400 * C.TICK_HZ) {
    w.step();
    w.events.length = 0;
  }
  return w;
}

/** The settlement a finished race hands telemetry. */
function settled(save: Save, w: World): Settlement {
  const of = (f: (r: (typeof w.riders)[number]) => number) => w.riders.map((r) => (r.thug ? 0 : f(r)));
  return settleRace(save, {
    place: w.standing,
    kos: w.kos,
    grudgeKos: w.grudgeKos,
    shoves: w.shoves,
    nearPay: w.flair.nearPay,
    chainPay: w.flair.chainPay,
    fines: w.fines,
    grudges: [...w.grudges],
    places: of((r) => r.place),
    koPlayer: of((r) => r.koPlayer),
    koByPlayer: of((r) => r.koByPlayer),
  });
}

let save: Save;
beforeEach(() => {
  host.sent.length = 0;
  save = parseSave(null);
  tele.begin(
    save,
    canvas,
    () => 2,
    () => look.p,
  );
  host.sent.length = 0;
});

describe('the session the analytics see', () => {
  it('counts the session into the save and sets the fields every event carries', () => {
    const s = parseSave(null);
    tele.begin(s, canvas, () => 1);
    expect(s.sessions).toBe(1);
    expect(s.firstDay).toBeGreaterThan(0);

    const f = host.common!();
    expect(f).toMatchObject({
      build: tele.BUILD,
      new_player: true,
      session_n: 1,
      days: 0,
      gfx: 1,
      orient: 'land',
      focus: true,
    });
    expect(f.rung).toBe(L.rung(s.div, s.tier));

    // §3.3.209: the class is the save's own; the rest of the lab's comes once its rules are in
    expect(f.lab_cls).toBe(0);
    expect(f).not.toHaveProperty('lab_power');
    s.reborn = 3;
    labHook.fields = (of) => ({ lab_power: of === s ? 4200 : 0, lab_held: 1 });
    expect(host.common!()).toMatchObject({ lab_cls: 3, lab_power: 4200, lab_held: 1 });
    labHook.fields = undefined;

    s.sessions = 40; // the field is capped, so the bucket stays a bucket
    expect(host.common!()).toMatchObject({ new_player: false, session_n: 20 });
  });

  it('reports an error kind three times and then stops', () => {
    for (let i = 0; i < 5; i++) errs.noWebgl();
    const es = named('error_report');
    expect(es.length).toBe(3);
    expect(es.map((e) => e.data.n)).toEqual([1, 2, 3]);
    expect(es[0].data).toMatchObject({ kind: 'no_webgl' });
  });
});

describe('a race, start to finish', () => {
  it('opens with the step it is on and the player as they stand', () => {
    const w = raced();
    tele.raceStart(w);
    const d = one('progression_started');
    expect(d).toMatchObject({
      tier: 0,
      div: 0,
      cup_race: 1,
      ride: 0,
      career_race: 1,
      cash: save.cash,
      up_total: 0,
      mutator: 'none',
    });
    expect(typeof d.step_id).toBe('string');
    expect(d.step_index).toBeGreaterThanOrEqual(0);
  });

  it('closes with how the race went, and a performance sample with it', () => {
    const w = raced();
    tele.raceStart(w);
    host.sent.length = 0;
    tele.crashed('car');
    tele.crashed('ko');
    tele.paused();
    for (let i = 0; i < 400; i++) tele.frame(16, true, true); // 6.4 s: past the sampler's 5 s floor

    const s = settled(save, w);
    tele.raceEnd(s);

    const name = w.standing <= L.PROMOTE ? 'progression_completed' : 'progression_failed';
    const d = one(name);
    expect(d).toMatchObject({
      place: w.standing,
      racers: w.racers,
      kos: w.kos,
      shoves: w.shoves,
      falls_car: 1,
      falls_ko: 1,
      pauses: 1,
      time_s: Math.round(w.time),
      input: 'none',
      earned: s.earned,
      cash: save.cash,
    });
    const p = one('performance_sample');
    expect(p).toMatchObject({ js_error_count: 0, webgl_context_loss_count: 0, dpr: 2, mpix: 0.9, frame_count: 400 });
    expect(p.fps_avg).toBeCloseTo(62.5, 1);
  });

  it('a restart is a failure with its own reason, and ends the race', () => {
    const w = raced();
    tele.raceStart(w);
    host.sent.length = 0;
    tele.raceRestart();
    expect(one('progression_failed')).toMatchObject({ reason: 'restart', started: true });

    host.sent.length = 0;
    tele.raceRestart(); // no race left to fail
    expect(host.sent).toEqual([]);
  });

  it('counts the purchases between races onto the next one', () => {
    const w = raced();
    tele.raceStart(w);
    tele.raceEnd(settled(save, w));
    tele.bought();
    tele.bought();
    host.sent.length = 0;
    tele.raceStart(raced(6));
    expect(one('progression_started').buys).toBe(2);
  });

  it('counts the lab pages opened over the results apart from the results (§3.3.209)', async () => {
    const { setPage } = await import('./lab/core/pages');
    let t = 1000;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => t);
    const run = (s: number) => {
      for (let i = 0; i < s; i++) {
        t += 1000;
        tele.frame(1000, false, true);
      }
    };
    try {
      const w = raced();
      tele.raceStart(w);
      tele.raceEnd(settled(save, w));
      funnel.setScreen('results');
      run(5);
      let up = true;
      setPage('lab_box', () => up);
      run(30);
      up = false;
      run(7);
      host.sent.length = 0;
      tele.raceStart(raced(6));
      expect(one('progression_started')).toMatchObject({ results_sec: 12, lab_sec: 30 });
      // and the next stop starts from nothing
      tele.raceEnd(settled(save, w));
      run(3);
      host.sent.length = 0;
      tele.raceStart(raced(7));
      expect(one('progression_started').results_sec).toBe(3);
      expect(one('progression_started')).not.toHaveProperty('lab_sec');
    } finally {
      clock.mockRestore();
      funnel.setScreen('title');
    }
  });

  it('says when the lab counted for a race and its rules had not come (§3.3.209)', () => {
    tele.raceStart(raced());
    expect(one('progression_started')).not.toHaveProperty('bare');
    host.sent.length = 0;
    tele.raceStart(raced(6), true);
    expect(one('progression_started').bare).toBe(true);
  });

  it('opens with who is on the road, once the lab’s rules can say (§3.3.219)', () => {
    tele.raceStart(raced());
    expect(one('progression_started')).not.toHaveProperty('foe_x');
    host.sent.length = 0;
    const start = { foe_cls: 2, foe_x: 2.26, lab_races: 31 };
    labHook.fields = (_, atStart) => (atStart ? start : { lab_power: 1, lab_held: 0, lab_lv: 5 });
    tele.raceStart(raced());
    labHook.fields = undefined;
    expect(one('progression_started')).toMatchObject(start);
  });

  // §3.3.219: past 64 fields, or 24 letters a key, server/wire.ts drops them and says nothing
  it('sends nothing the collector would drop', () => {
    labHook.fields = (_, atStart): Record<string, number> =>
      atStart ? { foe_cls: 2, foe_x: 2.26, lab_races: 31 } : { lab_power: 1, lab_held: 0, lab_lv: 5 };
    Object.assign(performance, { memory: { usedJSHeapSize: 5e7 } });
    try {
      const run = (seed: number, end: (w: World) => void) => {
        const w = raced(seed);
        tele.raceStart(w);
        for (let i = 0; i < 700; i++) tele.frame(16.7, true, true);
        end(w);
      };
      run(5, (w) => tele.raceEnd(settled(save, w)));
      run(6, () => tele.raceRestart());
      // §3.3.268: the session's own state, at its fullest: gone in the middle of a race with every fact standing
      look.p = { res: 0.65, cap: true };
      Object.assign(facts, {
        audio: 'interrupted',
        audio_ok: true,
        gl_gone: true,
        gl_back: 3,
        held: 4,
        held_now: false,
      });
      Object.assign(facts, { touch_lost: 2, touch_cut: 5, caps: 2, over: 'podium', auto: 'wait' });
      for (let i = 0; i < 12; i++) {
        const b = {
          id: '',
          tagName: 'BUTTON',
          classList: ['btn', `a-long-class-${i % 9}`],
          dataset: { k: 'speed' },
        };
        tapped({ closest: () => b } as unknown as Element, 'results');
      }
      funnel.setScreen('race');
      tele.raceStart(raced(7));
      funnel.leave('pagehide');
      tele.qualityChanged(1, 2, 'auto');
      tele.fpsCap(true, 29.97, 3);
      errs.saveReadNever(4, 200_000);
      errs.bridgeFailed('late', 8000);
      Object.assign(globalThis, { screen: { width: 390, height: 844 } });
      host.sent.push({ name: 'device_info', data: deviceInfo('Apple GPU') });
      host.sent.push({ name: 'boot_left', data: errs.bootLeft() });
      const common = host.common!();
      for (const name of ['session_end', 'fps_cap', 'error_report', 'device_info', 'boot_left'])
        expect(named(name).length, name).toBeGreaterThan(0);
      for (const name of ['progression_started', 'performance_sample', 'progression_failed'])
        expect(named(name).length, name).toBeGreaterThan(0);
      for (const { name, data } of host.sent) {
        const all = { ...common, ...data };
        expect(Object.keys(all).length, name).toBeLessThanOrEqual(LIMITS.fields);
        const got = parseBatch(
          JSON.stringify({ sid: 'abc', v: '1', n: 1, t: 1, evs: [{ e: name, i: 0, s: 1, t: 1, d: all }] }),
        );
        const kept = got.ok ? got.batch.evs[0].d : got.why;
        expect(
          Object.keys(all).filter((k) => typeof kept === 'string' || !(k in (kept ?? {}))),
          name,
        ).toEqual([]);
      }
    } finally {
      look.p = {};
      for (const k of Object.keys(facts)) delete facts[k];
      labHook.fields = undefined;
      Reflect.deleteProperty(performance, 'memory');
    }
  });
});

describe('the career milestones', () => {
  it('a won cup reports the cup, the promotion and the rides it opened', () => {
    const w = raced();
    save.cup.race = CUP_RACES - 1; // the last race of the cup, so its end is reported
    tele.raceStart(w);
    host.sent.length = 0;

    const s = settled(save, w);
    tele.raceEnd(s);
    if (!s.end) {
      expect(named('cup_completed')).toEqual([]);
      return;
    } // the bot did not finish the cup: nothing to report
    expect(one('cup_completed')).toMatchObject({
      rank: s.end.rank,
      promoted: s.end.promoted,
      champion: s.end.champion,
    });
    expect(named('division_reached').length).toBe(s.end.promoted ? 1 : 0);
    expect(named('season_reached').length).toBe(s.end.nextTier ? 1 : 0);
    for (const e of named('ride_unlocked')) expect(typeof e.data.affordable).toBe('boolean');
  });

  it('a nemesis made and a nemesis beaten each say so once', () => {
    const w = raced();
    tele.raceStart(w);
    host.sent.length = 0;
    const s = settled(save, w);
    tele.raceEnd(s);
    const want = (s.feud.fresh !== null ? 1 : 0) + (s.feud.beaten ? 1 : 0);
    expect(named('nemesis').length).toBe(want);
    for (const e of named('nemesis')) expect(['new', 'beaten', 'broken']).toContain(e.data.result);
  });
});
