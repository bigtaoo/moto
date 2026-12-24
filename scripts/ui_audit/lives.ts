// The saves scripts/ui_audit/depts.mjs opens the pages with: the growth model's one-hour-a-day life
// (scripts/grow/play.ts) after so many hours, written down as the game would have it (R11, §3.3.196). What the
// model counts and the save does not, or the other way round, is filled in with something a page can show.
//
//   npx tsx scripts/ui_audit/lives.ts 5 20 50     (a JSON object, a save for each)

import { ROSTER } from '../../src/sim/config';
import type { Deal } from '../../src/lab/sponsor/terms';
import { SETS, SLOTS } from '../../src/lab/gear/table';
import { pack as packPiece } from '../../src/lab/gear/piece';
import { pack as packTree, type TreeId } from '../../src/lab/train/tree';
import { WEAPONS } from '../../src/lab/trophy/table';
import { weekOf } from '../../src/weekly';
import { BUILT } from '../grow/built';
import { support } from '../grow/crew';
import { garage } from '../grow/garage';
import { ladder } from '../grow/licence';
import { player } from '../grow/lives';
import { own, PER_HOUR, type State } from '../grow/model';
import { play } from '../grow/play';
import { feats } from '../grow/trophy';
import { filled, points } from '../grow/train';

type Rec = Record<string, unknown>;
const without = <T>(o: Record<string, T>, ok: (v: T) => boolean): Record<string, T> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => ok(v)));

/** Each department's part of the save. */
const PARTS: Partial<Record<string, (s: State) => Rec>> = {
  archive: (s) => ({ xp: Math.floor(own<{ xp: number }>(s, 'archive').xp), got: own<Rec>(s, 'archive').level }),
  mods: (s) => {
    const { stars, plates } = own<Record<'stars' | 'plates', Record<string, number>>>(s, 'mods');
    return { stars: without(stars, (n) => n > 1), plates: without(plates, (n) => n > 0) };
  },
  research: (s) => {
    const { at, basic } = own<{ at: Rec; basic: Record<string, number> }>(s, 'research');
    return { ...at, basic: without(basic, (n) => n > 0) };
  },
  sponsor: (s) => {
    const m = own<{ done: number[]; deals: Deal[] }>(s, 'sponsor');
    return { done: m.done, deals: m.deals };
  },
  licence: (s) => ({ earned: s.cls }),
  train: (s) => Object.fromEntries(Object.entries(filled(points(s))).map(([id, l]) => [id as TreeId, packTree(l)])),
  trophy: (s) => {
    const m = own<{ rides: number[]; weapons: number[] }>(s, 'trophy');
    return {
      rides: m.rides.map(Math.floor),
      weapons: Object.fromEntries(WEAPONS.map((k, i) => [k, Math.floor(m.weapons[i] ?? 0)])),
      medals: ladder(s).medals,
      feats: feats(s),
    };
  },
  crew: (s) => {
    const m = own<{ ids: number[]; feuds: number[] }>(s, 'crew');
    const signed = m.ids.filter((id) => id);
    return { signed, mate: m.ids.includes(0), sup: support(m), feuds: m.feuds.map(Math.floor) };
  },
  // what is on the bench: a crate with a mate's cards in it, if there is a mate
  box: (s) => {
    const mate = s.has.has('crew') ? own<{ ids: number[] }>(s, 'crew').ids.slice(-1)[0] : undefined;
    const things = [
      mate === undefined ? { is: 'mix', cash: 900, data: 30 } : { is: 'cards', cash: 0, data: 0, id: `m${mate}`, n: 6 },
      { is: 'cards', cash: 0, data: 0, id: 'r0', n: 12 },
      { is: 'cash', cash: 4200, data: 0 },
    ];
    return { seed: 7, no: s.runs, have: { paper: 1, iron: 2, safe: 1 }, toward: 1, out: { kind: 'safe', things } };
  },
  gear: (s) => {
    const m = own<{ bag: number[][]; level: number[] }>(s, 'gear');
    const all = m.bag.map((n, slot) =>
      n.flatMap((k, q) =>
        Array.from({ length: Math.floor(k) }, (_, i) =>
          packPiece({ slot, set: (i + slot) % SETS.length, q, lines: [0, 3, 6], washes: 0 }),
        ),
      ),
    );
    return { worn: SLOTS.map((_, i) => all[i].pop() ?? null), bag: all.flat(), lv: m.level };
  },
  rally: (s) => ({ clear: own<{ cleared: number }>(s, 'rally').cleared }),
  // this week's races; and from a day's play on, last week's end, not seen yet
  tower: (s) => {
    const m = own<{ floor: number; stars: number }>(s, 'tower');
    let left = m.stars - m.floor;
    const d = Array.from({ length: m.floor }, (_, i) => {
      const more = Math.min(2, Math.ceil(left / (m.floor - i)));
      left -= more;
      return '137'[more];
    }).join('');
    return { s: d, got: Math.floor(m.stars / 25), wk: { w: 0, n: 0 } };
  },
  league: (s) => {
    const { group, pts } = own<{ group: number; pts: number[] }>(s, 'league');
    const w = weekOf(Date.now());
    const top = pts.map(Math.round).sort((a, b) => b - a);
    const won = group > 0;
    const gear = [0, 1]
      .slice(won ? 0 : 1)
      .map((slot) => packPiece({ slot, set: 2, q: 2, lines: [0, 3, 6], washes: 0 }));
    const last = { w: w - 1, g: 0, place: won ? 4 : 8, pts: 20_000, move: won ? 1 : 0, gear, paint: won, seen: false };
    return { w, g: group, top, n: top.length, ...(s.day > 6 ? { last, paid: [w - 1] } : { last: null, paid: [] }) };
  },
  hunt: (s) => {
    const { lv, runs, got } = own<{ lv: number; runs: number[]; got: number }>(s, 'hunt');
    const top = runs.map(Math.round).sort((a, b) => b - a);
    return { w: weekOf(Date.now()), lv: Math.max(1, lv), up: s.day > 6 && got < 3, top, n: top.length, got, old: [] };
  },
};

export function saveOf(s: State): Rec {
  const g = garage(s);
  const l = ladder(s);
  const cards = s.has.has('mods') ? own<{ cards: Record<string, number> }>(s, 'mods').cards : {};
  const core = {
    played: 0,
    data: Math.floor(s.data),
    cards: without(Object.fromEntries(Object.entries(cards).map(([k, n]) => [k, Math.floor(n)])), (n) => n > 0),
  };
  const lab: Rec = { core };
  for (const id of BUILT) if (PARTS[id]) lab[id] = PARTS[id](s);
  return {
    v: 7,
    races: s.runs,
    played: s.runs,
    cash: Math.floor(s.cash),
    reborn: s.cls,
    tier: s.tier,
    div: s.div,
    endless: s.plus,
    titles: l.cups.length,
    up: g.up,
    garage: { cur: g.rides - 1, owned: Array.from({ length: g.rides }, (_, i) => i) },
    cup: { race: l.race, pts: l.pts.length ? l.pts : ROSTER.map(() => 0) },
    lab,
  };
}

// the endless nodes are in the game wherever their department is (G22)
const has = new Set<string>([...BUILT, 'plating']);
console.log(
  JSON.stringify(
    Object.fromEntries(process.argv.slice(2).map((h) => [h, saveOf(play(player(1, Number(h) * PER_HOUR), has))])),
  ),
);
