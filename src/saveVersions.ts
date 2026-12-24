// The save's format versions (S01). A save carries `v`; one written before versions existed has none and
// is v0. Reading one runs every step from its version up to SAVE_V, once, on the raw JSON, and src/meta.ts
// then only checks what it finds. Before this the reader guessed an old save's age from its shape on
// every read, and each guess stayed in it for good.
//
// Adding a format change: push one step here and bump nothing else -- SAVE_V is the table's length.

import { upgradeCost } from './sim/config';
import { UPGRADE_MAX } from './sim/ladder';
import { FIRST_CUP } from './cup';
import { keptAt, OLD_AT, T06_AT } from './opens';

/** A save as JSON.parse gave it: nothing in it is trusted yet. */
export type RawSave = Record<string, unknown>;

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/** 3.3.35 renamed two knockdown achievements with their targets: old id -> today's. */
const ACH_WAS: Record<string, string> = { kos25: 'koRace', kos1000: 'koLife' };

/** Step `i` takes a save from version `i` to `i + 1`, in place. */
const STEPS: ((s: RawSave) => void)[] = [
  // v0 -> v1: the three guesses the reader used to make on every read
  (s) => {
    // 3.3.60: a career that has not finished a race yet starts on the short first cup, also when an older
    // build stored its save before that race
    const cup = obj(s.cup);
    if (cup?.of !== FIRST_CUP && !num(s.races) && !num(cup?.race)) s.cup = { ...(cup ?? {}), of: FIRST_CUP };
    // 3.3.42 cut toughness from six levels to three: a level that no longer exists is paid back, or it
    // would be a silent fine on the players who had got furthest
    const up = obj(s.up);
    if (up) {
      let back = 0;
      for (const k of ['top', 'steer', 'hp'] as const) {
        for (let l = UPGRADE_MAX[k]; l < Math.min(99, Math.floor(num(up[k]))); l++) back += upgradeCost(l);
      }
      if (back) s.cash = num(s.cash) + back;
    }
    // 3.3.35: an old save keeps the achievements it won under their old names
    if (Array.isArray(s.ach)) s.ach = s.ach.map((id) => (typeof id === 'string' && id in ACH_WAS ? ACH_WAS[id] : id));
  },
  // v1 -> v2 (S11): the profile's counts. The races already run were all on rides nobody counted; they go
  // to the ride in the garage now, the best guess there is, so "most ridden" is not empty for an old hand.
  // The rest (chain, places, head to head) starts at 0: a save never kept them.
  (s) => {
    if (obj(s.prof)) return;
    const races = Math.max(0, Math.floor(num(s.races)));
    const ride = Math.max(0, Math.floor(num(obj(s.garage)?.cur)));
    const rode: number[] = [];
    rode[ride] = races;
    s.prof = { chain: 0, rode: Array.from(rode, (n) => n ?? 0) };
  },
  // v2 -> v3 (S13): the rebuild count and the pit's services. Every career before this is on its first
  // build and has bought nothing in the pit.
  (s) => {
    s.reborn = Math.max(0, Math.floor(num(s.reborn)));
    if (!obj(s.pit)) s.pit = {};
  },
  // v3 -> v4 (S14): the back items and the collection (weekly tasks, the book, the new achievements). An
  // older save owns no back item and has seen nothing yet; src/col.ts starts its week on first read.
  (s) => {
    if (!obj(s.back)) s.back = { cur: 0, owned: [0] };
    if (!obj(s.col)) s.col = {};
  },
  // v4 -> v5 (T01): races run ever (`played`), which a rebuild and a deleted save keep, and the write time
  // (`at`). Every race an older save ran is still in `races`; when it was written nobody knows, so 0.
  (s) => {
    s.played = Math.max(0, Math.floor(num(s.played)), Math.floor(num(s.races)));
    s.at = Math.max(0, Math.floor(num(s.at)));
  },
  // v5 -> v6 (T06, §3.3.123): one system a race, in a new order (src/opens.ts). A career that had something
  // open under the old table keeps it, though the new one would open it a few races later.
  (s) => {
    s.open = keptAt(Math.max(0, Math.floor(num(s.races))), OLD_AT);
  },
  // v6 -> v7 (G01): the crash lab's record. Only the shared part is made here, with the races run up to this
  // moment: a department that finds no record of its own yet pays for those races (src/lab/core/run.ts).
  // Later departments add their own part under `lab`, so the progression plan needs no further step.
  // G09, before v7 was ever live: the opening order was laid out again, and what v6's had open stays open.
  (s) => {
    const played = Math.max(0, Math.floor(num(s.played)), Math.floor(num(s.races)));
    s.lab = { ...obj(s.lab), core: { ...obj(obj(s.lab)?.core), played } };
    const open = Array.isArray(s.open) ? s.open : [];
    s.open = [...new Set([...open, ...keptAt(Math.max(0, Math.floor(num(s.races))), T06_AT)])];
  },
];

/** The version a save written by this build carries. */
export const SAVE_V = STEPS.length;

/**
 * The save brought up to SAVE_V. A save from a newer build than this one (a player who went back a version)
 * is read as it stands: its version is kept, so this build's writes don't claim to have migrated it.
 */
export function migrate(s: RawSave): RawSave {
  const from = Math.max(0, Math.floor(num(s.v)));
  if (from >= SAVE_V) return s;
  for (let v = from; v < SAVE_V; v++) STEPS[v](s);
  s.v = SAVE_V;
  return s;
}
