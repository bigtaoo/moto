import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Fields, Session } from './telemetry-read.ts';
import { sessions } from './telemetry-read.ts';
import { fromFacts, type FactSession } from './telemetry-facts.ts';
import {
  idle,
  lastDeed,
  margin,
  ours,
  raced,
  reach,
  report,
  returned,
  screen,
  sort,
  wilson,
} from './telemetry-newcomers.ts';

// P03: the newcomers' report, on made-up sessions kept in scripts/samples -- nobody in there is real. The whole
// text is held: a change to who is left out, or to how a number is counted, has to show up in this file's diff.
// After a change meant to be there: REPORT=write npx vitest run scripts/telemetry-newcomers.test.ts

const text = (name: string): string =>
  readFileSync(new URL(`./samples/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const sample = (): Session[] => sessions(text('newcomers.ndjson').split('\n'));
const list = new Set(['own2']);

it('says the same of the sample every time, whatever order the sessions come in', () => {
  const said = report(sample(), { list });
  if (process.env.REPORT === 'write') writeFileSync(new URL('./samples/newcomers.md', import.meta.url), said);
  expect(said).toBe(text('newcomers.md'));
  expect(report(sample().reverse(), { list })).toBe(said);
});

it('prints no id unless asked', () => {
  const who = sample().flatMap((s) => [s.sid, s.uid ?? s.sid]);
  const said = report(sample(), { list });
  for (const id of who) expect(said).not.toMatch(new RegExp(`\\b${id}\\b`));
  expect(report(sample(), { list, ids: true })).toContain('| made-01 |');
  expect(report(sample(), { list, brief: true })).not.toContain('### 每个新玩家');
});

describe('who is left out', () => {
  const { kept, out, unread } = sort(sample(), list);
  const who = (ps: { all: Session[] }[]): string[] => ps.map((p) => p.all[0].uid ?? '?');

  it('is one of each rule, and the near misses stay', () => {
    expect(who(out.ours)).toEqual(['own1', 'own2']);
    expect(who(out.software)).toEqual(['cpu']);
    expect(who(out.untouched)).toEqual(['mia']);
    expect(who(out.idle)).toEqual(['ned']);
    expect(unread).toHaveLength(1);
    // twelve minutes open with a race finished; the picture down to 0 later on; untouched only the first time
    for (const near of ['ida', 'jon', 'kim']) expect(who(kept)).toContain(near);
  });

  it('puts everybody in one pile', () => {
    const piles = [...who(kept), ...Object.values(out).flatMap(who)];
    expect(new Set(piles).size).toBe(piles.length);
    expect(piles.length).toBe(new Set(sample().flatMap((s) => s.uid ?? [])).size);
  });

  it('reads the first session somebody was there for', () => {
    const kim = kept.find((p) => p.all[0].uid === 'kim');
    expect(kim?.first).toBe(kim?.all[1]);
  });

  it('takes any host but the real page for ours', () => {
    const [s] = sample();
    expect(ours({ ...s, host: 'playgama' }, new Set())).toBe(false);
    for (const host of ['qa_tool', 'mock', 'playgama_sandbox']) expect(ours({ ...s, host }, new Set())).toBe(true);
    // the live package was built from an unclean tree once: that is no sign of ours
    expect(ours({ ...s, v: '0.2.0+ef520a3.dirty' }, new Set())).toBe(false);
  });
});

it('is as sure as the data-check table says', () => {
  const said = (k: number, n: number): string =>
    wilson(k, n)
      .map((x) => Math.round(x * 100))
      .join('-');
  expect([said(10, 20), said(4, 20), said(2, 20), said(16, 20)]).toEqual(['30-70', '8-42', '3-30', '58-92']);
  expect([said(55, 110), said(22, 110)]).toEqual(['41-59', '14-28']);
  // the skill: twenty each are told apart some forty points off
  expect(margin(20)).toContain('要差约 44 个百分点');
  expect(margin(0)).toContain('没有新玩家');
});

it('counts a return only for those whose day has come', () => {
  const { kept } = sort(sample(), list);
  const fresh = kept.filter((p) => p.fresh);
  const end = Date.UTC(2026, 11, 10) / 86_400_000;
  expect(returned(fresh, 1, end)).toEqual({ back: 1, of: 11 }); // lea came on the last day
  expect(returned(fresh, 7, end)).toEqual({ back: 1, of: 6 });
});

it('takes the newcomers of the days asked for, and still sees them come back later', () => {
  const said = report(sample(), { list, to: '2026-12-01', brief: true });
  expect(said).toContain('**这批有 2 个新玩家。**');
  expect(said).toContain('| 第 7 天 | 1 | 2 | 50% |');
});

it('counts a tower, hunt or league race once, not as a free race too', () => {
  const rows = raced(sample().filter((s) => s.uid === 'ann'));
  expect(rows.find((r) => r.kind === '爬塔')).toMatchObject({ cls: 'D', n: 1 });
  expect(rows.find((r) => r.kind === '自由赛')).toMatchObject({ cls: 'D', n: 1 }); // two free_start, one the tower's
});

// ---- Playgama's pages --------------------------------------------------------------------------

/** A page's session as the console gives it: a batch's events by name, all at the batch's time. */
function page(batches: [number, [string, Fields?][]][], more: Partial<FactSession> = {}): FactSession {
  const facts = batches.flatMap(([ms, evs]) =>
    evs
      .map(([name, d]) => ({ name, offset_ms: ms, fields: { build: 'x', new_player: true, gfx: 3, ...d } }))
      .sort((a, b) => (a.name < b.name ? -1 : 1)),
  );
  return {
    session_ref: 'made-ref',
    user_ref: 'made-user',
    platform_id: 'playgama',
    session_start: '2026-12-20T10:00:00.000Z',
    chunks: [{ chunk_index: 0, facts }],
    ...more,
  };
}

describe("Playgama's session facts", () => {
  const [s] = fromFacts({
    sessions: [
      page([
        [
          0,
          [
            ['game_loaded', { ms: 2100 }],
            ['first_input', { ms: 5400 }],
            ['progression_started', { career_race: 1 }],
          ],
        ],
        [30_000, [['tutorial_step', { step: 'steer', sec: 9 }], ['play_30s']]],
        [
          90_000,
          [
            ['progression_completed', { career_race: 1 }],
            ['garage_opened', { career_race: 1, screen: 'results' }],
            ['progression_started', { career_race: 2 }],
            ['tutorial_completed', { sec: 80 }],
          ],
        ],
        [
          120_000,
          [
            ['progression_failed', { career_race: 2, reason: 'abandon' }],
            ['session_end', { sec: 118, reason: 'race', races: 1, played: 95 }],
          ],
        ],
      ]),
    ],
  });

  it('are put back in the order they happened', () => {
    expect(s.evs.map((e) => e.e)).toEqual([
      'game_loaded',
      'first_input',
      'progression_started',
      'tutorial_step',
      'play_30s',
      'tutorial_completed',
      'progression_completed',
      'garage_opened',
      'progression_started',
      'progression_failed',
      'session_end',
    ]);
    expect(s.evs.map((e) => e.i)).toEqual(s.evs.map((_, i) => i));
  });

  it('keep the clock of the events that have one', () => {
    const when = (e: string): number | undefined => s.evs.find((x) => x.e === e)?.s;
    expect([when('game_loaded'), when('first_input'), when('tutorial_step'), when('session_end')]).toEqual([
      2.1, 5.4, 9, 118,
    ]);
  });

  it('read like any other session', () => {
    expect(s).toMatchObject({ sid: 'made-ref', uid: 'made-user', v: 'x', host: 'playgama' });
    expect(reach(s)).toBe(4); // race 2 begun
    expect(lastDeed(s)).toBe('progression_started（第 2 场）');
    expect(screen(s)).toBe('比赛中');
    expect(idle(s)).toBe(false);
    expect(report([s])).toContain('事件约 30 秒发一批');
  });

  it("leave Playgama's own QA out", () => {
    const qa = fromFacts({
      sessions: [page([[0, [['game_loaded'], ['first_input', { ms: 1 }]]]], { platform_id: 'qa_tool' })],
    });
    expect(sort(qa).out.ours).toHaveLength(1);
  });
});
