import { globSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Stored, WireEvent } from '../server/wire.ts';
import { began, byPlayer, cameBack, playersReport, races, SHOPS, spent, STAKES } from './telemetry-players.ts';
import { sessions, type Fields, type Session } from './telemetry-read.ts';

// §3.3.219: one line a player, on made-up sessions: how far, what was bought, and where they were last.

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 20);

function made(sid: string, uid: string | undefined, day: number, evs: [string, number, Fields?][]): Session {
  const list = evs.map(
    ([e, s, d], i): WireEvent => ({ e, i, s, t: T0 + day * DAY + s * 1000, d: { build: 'x', ...d } }),
  );
  const b: Stored = { sid, uid, v: '0.2.0', n: 0, t: T0, rt: T0, evs: list };
  return sessions([JSON.stringify(b)])[0];
}

const first = made('a1', 'ann', 0, [
  ['progression_started', 5, { career_race: 1 }],
  ['progression_completed', 95, { career_race: 1 }],
  ['upgrade_purchased', 100, { price: 300, cash: 20 }],
  ['ride_chosen', 101, { ride: 1, price: 3500 }],
  ['ride_chosen', 102, { ride: 0, price: 0 }],
  ['session_end', 110, { reason: 'results', races: 1, played: 90 }],
]);
const second = made('a2', 'ann', 3, [
  ['progression_started', 5, { career_race: 9, lab_cls: 1, lab_power: 1200 }],
  ['pit_bought', 90, { kind: 'mate', price: 800 }],
  ['deal_signed', 91, { kind: 'kos', price: 200 }],
  ['wallet', 92, { src: 'mods.star', cash: -5000, cards: -10 }],
  ['wallet', 93, { src: 'mods.star', cash: -1000, cards: -20 }],
  ['wallet', 94, { src: 'research.race', cash: 0, data: 40 }],
  ['session_end', 99, { reason: 'lab_mods', races: 1, played: 80, lab_cls: 1, lab_power: 1300 }],
]);
const guest = made('b1', undefined, 1, [['boot_left', 1, { stage: 'bridge', ms: 900 }]]);

it('puts sessions in the order they began, not the order they ended or lasted', () => {
  expect([second, guest, first].sort((a, b) => began(a) - began(b)).map((s) => s.sid)).toEqual(['a1', 'b1', 'a2']);
  expect(began({ ...first, evs: [] })).toBe(0);
});

it('takes a player’s sessions together, in order, and one without a save by itself', () => {
  expect(byPlayer([second, guest, first]).map((ss) => ss.map((s) => s.sid))).toEqual([['a1', 'a2'], ['b1']]);
});

it('knows how many races a career had ridden, from either end of one', () => {
  expect(races([first])).toBe(1);
  expect(races([first, second])).toBe(8); // the ninth had begun and never came in
  expect(races([made('c', 'c', 0, [['idle', 9, { career: '20-49' }]])])).toBe(20);
  expect(races([guest])).toBe(0);
});

it('adds up what was spent, by where', () => {
  expect(spent([first, second])).toEqual({ garage: 300, shop: 3500, pit: 1000, mods: 6000, 'mods cards': 30 });
  expect(spent([guest])).toEqual({});
});

it('says where each player was last', () => {
  const out = playersReport([second, guest, first]);
  expect(out[0]).toBe('players (2), by the day they came');
  expect(out[1]).toMatch(/ann .*2 sessions.*2026-12-20 to 2026-12-23.* 8 races.*C1 1300.*lab_mods/);
  expect(out[2]).toContain('spent: mods 6000, shop 3500, pit 1000, garage 300, mods cards 30');
  expect(out[3]).toMatch(/\(b1\).*1 sessions.*2026-12-21 .*boot_left \(bridge/);
  expect(out).toHaveLength(4);
  expect(playersReport([])).toEqual([]);
});

it('knows every purchase the shops send', () => {
  const said = ['src/shopActions.ts', 'src/view/pitTab.ts'].flatMap((f) =>
    [...readFileSync(f, 'utf8').matchAll(/'([a-z]+_(?:purchased|chosen|bought|signed))'/g)].map((m) => m[1]),
  );
  expect([...new Set(said)].sort()).toEqual(Object.keys(SHOPS).sort());
});

// X07: a free race's stake, a mended streak and a rally's stake. What was put down is told whole and what came of it
// beside it, so a player who wins it all back is not taken for one who never spent.
const staker = made('c1', 'cat', 2, [
  ['free_start', 1, { stake: 500, cash: 4500 }], // left half way: begun again below
  ['free_start', 20, { stake: 500, cash: 4000 }],
  ['free_end', 90, { stake: 500, paid: 900, place: 1 }],
  ['free_start', 95, { stake: 0, cash: 4900 }],
  ['free_end', 150, { stake: 0, paid: 0, place: 4 }],
  ['streak_mend', 160, { via: 'cash', lost: 6, n: 7, cost: 1200, paid: 350 }],
  ['streak_mend', 170, { via: 'ad', lost: 3, n: 4, cost: 0, paid: 250 }],
  ['rally_start', 180, { lv: 2, stake: 2000, clear: 1 }],
  ['wallet', 180, { src: 'rally.stake', cash: -2000, data: 0, cards: 0 }],
  ['rally_end', 400, { lv: 2, won: 1, stake: 2000, back: 5000 }],
  ['wallet', 400, { src: 'rally.clear', cash: 5000, data: 0, cards: 0 }],
  ['wallet', 410, { src: 'market.buy', cash: -700, data: 0, cards: 3 }],
]);

it('tells each stake by itself, whole and once, and what came back beside it', () => {
  expect(spent([staker])).toEqual({ 'free stake': 1000, 'streak mend': 1200, 'rally stake': 2000, market: 700 });
  expect(cameBack([staker])).toEqual({ 'free stake': 900, 'streak mend': 350, 'rally stake': 5000 });
  expect(cameBack([first, second])).toEqual({});
  expect(playersReport([staker]).slice(2)).toEqual([
    '                spent: rally stake 2000, streak mend 1200, free stake 1000, market 700',
    '                back: rally stake 5000, free stake 900, streak mend 350',
  ]);
});

it('knows every place the game takes cash, and reads fields those events have', () => {
  const code = globSync('src/**/*.ts')
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => !f.endsWith('.test.ts'))
    .map((f) => [f, readFileSync(f, 'utf8')] as const);
  // a line more here is cash the report does not see: give its event a place in SHOPS or STAKES, or send it by the wallet
  const takes = code.map(([f, s]) => [f, (s.match(/\bcash\s*-=|\bsave\.cash\s*=[^=][^;]*-/g) ?? []).length] as const);
  expect(Object.fromEntries(takes.filter(([, n]) => n))).toEqual({
    'src/gameFlow.ts': 1, // free_start
    'src/garageRules.ts': 2, // upgrade_purchased, ride_chosen
    'src/lab/core/wallet.ts': 1, // wallet
    'src/pit.ts': 2, // pit_bought, deal_signed
    'src/shop.ts': 1, // weapon_bought (paints, hats and backs are paid from the show purse)
    'src/streakMend.ts': 1, // streak_mend
    'src/tune.ts': 2, // tune_bought, repair_bought
  });
  for (const [name, k] of Object.entries(STAKES)) {
    const sent = code.map(([, s]) => s.match(new RegExp(`event\\('${name}', \\{([^}]*)\\}`))?.[1]).find(Boolean) ?? '';
    for (const field of [k.out, k.back]) if (field) expect(sent, name).toMatch(new RegExp(`\\b${field}\\b`));
  }
});
