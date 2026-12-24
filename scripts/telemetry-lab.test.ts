import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Stored, WireEvent } from '../server/wire.ts';
import { LAB_EVENTS, labAll, labMark, labReport, labSeen } from './telemetry-lab.ts';
import { COMMON, own, sessions, type Fields, type Session } from './telemetry-read.ts';

// §3.3.209: the lab's events as the two scripts read them, on made-up sessions, and the event dictionary
// (docs/遥测事件.md) held against the code.

const common = (more: Fields = {}): Fields => ({ build: 'test', device: 'desktop', new_player: false, ...more });
const lab = (cls: number, power: number, held = 0) => common({ lab_cls: cls, lab_power: power, lab_held: held });

function made(sid: string, uid: string, evs: [string, number, Fields][]): Session {
  const list = evs.map(([e, s, d], i): WireEvent => ({ e, i, s, t: 1764000000000 + s * 1000, d }));
  const b: Stored = { sid, uid, v: '0.2.0', n: 0, t: 1764000000000, rt: 1764000000001, evs: list };
  return sessions([JSON.stringify(b)])[0];
}

const player = made('s1', 'p1', [
  ['game_loaded', 1, common({ lab_cls: 2 })], // its rules are not in yet
  ['progression_started', 5, { ...lab(2, 3100, 1), step_id: 'x' }],
  ['wallet', 60, { ...lab(2, 3100, 1), src: 'research.race', cash: 0, data: 40 }],
  ['lab_open', 65, { ...lab(2, 3100, 1), dept: 'lobby', new: 0 }],
  ['lab_open', 70, { ...lab(2, 3100, 1), dept: 'research', new: 1 }],
  ['res_buy', 72, { ...lab(2, 3150, 1), line: 'drive', cash: 900, data: 30 }],
  ['wallet', 72, { ...lab(2, 3150, 1), src: 'research.buy', cash: -900, data: -30 }],
  ['lab_open', 80, { ...lab(2, 3150, 1), dept: 'research', new: 0 }],
  ['progression_started', 90, { ...lab(2, 3150, 1), results_sec: 4, lab_sec: 26 }],
  ['wallet', 150, { ...lab(2, 3300), src: 'research.race', data: 45 }],
  ['progression_started', 160, { ...common({ lab_cls: 2 }), results_sec: 6, bare: true }],
  ['session_end', 170, { ...lab(2, 3300), reason: 'lab_box', races: 3, played: 100 }],
]);
const rookie = made('s2', 'p2', [
  ['game_loaded', 1, common({ lab_cls: 0 })],
  ['session_end', 20, { ...common({ lab_cls: 0 }), reason: 'race' }],
]);
const old = made('s3', 'p3', [['game_loaded', 1, common()]]); // a build from before the fields

describe('the lab in one session', () => {
  it('takes the class, the power and the holding back from the last event that said them', () => {
    expect(labMark(player)).toBe('C2 3300');
    expect(labMark(made('s4', 'p4', [['idle', 9, lab(1, 900, 1)]]))).toBe('C1 900 held');
    expect(labMark(rookie)).toBe('C0');
    expect(labMark(old)).toBe('');
  });

  it('adds up what was opened, what was done and what each source gave and took', () => {
    const l = labSeen(player);
    expect(l.opened).toEqual({ lobby: 1, research: 2 });
    expect(l.did).toEqual({ res_buy: 1 });
    expect(l.purse).toEqual({
      'research.race': { data: 85 },
      'research.buy': { cash: -900, data: -30 },
    });
    expect([l.sec, l.bare, l.left]).toEqual([26, 1, 'lab_box']);
  });

  it('keeps the four fields out of what an event says of its own', () => {
    expect(own(player.evs[1])).toEqual({ step_id: 'x' });
    for (const k of ['lab_cls', 'lab_power', 'lab_held', 'lab_lv']) expect(COMMON.has(k)).toBe(true);
  });
});

describe('the lab over many sessions', () => {
  it('counts sessions and players, and says nothing where nobody got that far', () => {
    const twin = made('s5', 'p1', [['lab_open', 3, { ...lab(3, 5000), dept: 'research', new: 0 }]]);
    const all = labAll([player, twin, rookie, old]);
    expect(all.sessions).toBe(2);
    expect(all.players).toBe(2 - 1);
    expect(all.events.get('open research')).toEqual({ times: 3, sessions: 2, players: 1 });
    expect(all.events.get('res_buy')).toEqual({ times: 1, sessions: 1, players: 1 });
    const text = labReport([player, twin, rookie, old]).join('\n');
    expect(text).toContain('lab: opened by 1 of the 1 players with 4 races or more (2 sessions), median power');
    expect(text).toMatch(/research\.buy\s+cash -900\s+data -30/);
    expect(text).toContain('1 race(s) went without the rules');
    expect(labReport([rookie, old])).toEqual([]);
  });

  it('counts as inside only who opened a page, out of who had the races for it (§3.3.219)', () => {
    const paid = made('s6', 'p6', [
      ['progression_completed', 90, { ...lab(0, 700), career_race: 6 }],
      ['wallet', 91, { ...lab(0, 700), src: 'research.race', data: 40 }],
    ]);
    const all = labAll([player, paid, rookie, old]);
    expect([all.sessions, all.players, all.could]).toEqual([1, 1, 2]);
    expect(all.purse['research.race']).toEqual({ data: 125 }); // what came in is still counted
    expect(labReport([paid]).join('\n')).toContain('opened by 0 of the 1 players');
  });
});

/** Every .ts of the game under `dir` that is not a test. */
const files = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => join(dir, f));
const read = (f: string): string => readFileSync(f, 'utf8');
const doc = read('docs/遥测事件.md');
const code = [...files('src/lab'), ...files('src/view/lab')].map(read);

describe('the event dictionary', () => {
  it('has every event the lab sends, and so does the list the scripts go by', () => {
    const sent = new Set(code.flatMap((t) => [...t.matchAll(/\bevent\(\s*'([a-z_]+)'/g)].map((m) => m[1])));
    expect(sent.size).toBeGreaterThan(25);
    expect([...sent].filter((e) => !doc.includes(`\`${e}\``))).toEqual([]);
    // these two are older than the lab and are sent from outside it as well
    expect([...LAB_EVENTS].sort()).toEqual([...sent].filter((e) => e !== 'ad_offer' && e !== 'pit_bought').sort());
  });

  it('has every source of the wallet, and none that is not in the code', () => {
    const depts = readdirSync('src/lab', { withFileTypes: true, encoding: 'utf8' })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    const dotted = new RegExp(`'((?:${depts.join('|')}|lobby)\\.[a-z0-9]+)'`, 'g');
    const plain = new RegExp(`\\b(?:give|spend)\\([^;]*,\\s*'(${depts.join('|')})'\\)`, 'g');
    const all = [
      ...code,
      ...files('src')
        .filter((f) => !/^src.(lab|view.lab|i18n)/.test(f))
        .map(read),
    ];
    const said = new Set(all.flatMap((t) => [...t.matchAll(dotted), ...t.matchAll(plain)].map((m) => m[1])));
    const row = doc.split('\n').find((l) => l.startsWith('| `wallet` |'))!;
    const listed = [...row.slice(row.indexOf('现有的 `src`')).matchAll(/`([a-z]+(?:\.[a-z0-9]+)?)`/g)].map((m) => m[1]);
    expect(listed.filter((s) => s !== 'src').sort()).toEqual([...said].sort());
  });

  it('has the common fields', () => {
    for (const k of COMMON) expect(doc, k).toContain(`| \`${k}\` |`);
  });
});
