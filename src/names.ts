// What the player reads for a division, a season, a stage and a rider (S05). The sim keeps its English
// names as ids: telemetry and the platform's level events still send those, so old data lines up.
// Everything the player sees goes through here and the language packs.

import { t, type Key } from './i18n';
import { tl, type LateKey } from './i18n/late';
import * as C from './sim/config';
import * as L from './sim/ladder';
import { CLASS_ROADS, NEW_ROADS, OLD_ROADS, roadId } from './sim/roads';

/** A road by its id (src/sim/roads.ts; the first five are the divisions' own), in the player's language. The classes'
 *  roads are late words (§3.3.213): until those are in, the sim's English name for it, never a gap. */
const roadName = (id: number): string =>
  id < OLD_ROADS ? t(`div${id}` as Key) : tl(`div${id}` as LateKey) || NEW_ROADS[id - OLD_ROADS].name;

/** A season (tier) by index, in the player's language. */
export const tierName = (tier: number): string => t(`tier${Math.max(0, Math.min(L.TIERS.length - 1, tier))}` as Key);

/** A stage as `L.stage` would name it for the same arguments: the road, its season after the first, and the endless
 *  `+n`. `cls`: the licence class (a save's `reborn`), whose roads may be others (G18a). */
export function stageName(div: number, tier: number, plus = 0, cls = 0, road?: number): string {
  const slot = Math.max(0, Math.min(L.DIVISIONS.length - 1, div));
  const ti = Math.max(0, Math.min(L.TIERS.length - 1, tier));
  return named(
    roadId(slot, Math.min(CLASS_ROADS.length - 1, cls), road, ti, ti === L.TIERS.length - 1 ? plus : 0),
    tier,
    plus,
  );
}

/** Just the road of a class's division, for a page that has no use for the season. Legend's roads go by the season
 *  (G18b), so it has to be told; without one it is all the roads that division has over a career. */
export function classRoad(div: number, cls: number, tier?: number): string {
  const of = (ti: number) => roadName(roadId(div, cls, undefined, ti));
  return tier !== undefined ? of(tier) : [...new Set(L.TIERS.map((_, ti) => of(ti)))].join(' / ');
}

function named(road: number, tier: number, plus: number): string {
  const ti = Math.max(0, Math.min(L.TIERS.length - 1, tier));
  const n = ti === L.TIERS.length - 1 ? Math.max(0, Math.floor(plus)) : 0;
  const d = roadName(road);
  return (ti ? t('stageOf', { t: tierName(ti), d }) : d) + (n ? ` +${n}` : '');
}

/**
 * The name of a stage the sim already built (a world's `div`). Its road is the one with its zone: a class may ride
 * another than the division's own (G18a), so the index the world keeps (`divIndex`) only helps out. The endless count is the ` +n` that `L.stage` puts on the
 * name; names.test pins that format for every stage, so a change to it fails there, not on the screen.
 */
export function stageLabel(st: L.Stage, div: number): string {
  const plus = / \+(\d+)$/.exec(st.name);
  const isIt = (r: { env: string }) => r.env === st.env;
  const own = L.DIVISIONS.findIndex(isIt);
  const road = own < 0 ? OLD_ROADS + NEW_ROADS.findIndex(isIt) : own;
  return named(road < OLD_ROADS && own < 0 ? div : road, st.tier, plus ? Number(plus[1]) : 0);
}

/** The line under the division's pill before a race: `extra`, then the hints of what this race adds. Legend adds
 *  everything at once (G18b), and then each says only its name, what comes before its colon. */
export function ruleLine(extra: string, hints: readonly (string | false | undefined)[]): string {
  const all = hints.filter((h): h is string => !!h);
  const short = all.length + (extra ? 1 : 0) > 2;
  return [extra, ...all.map((h) => (short ? h.split(/[:：]/)[0].trim() : h))].filter(Boolean).join(' · ');
}

/** G13: what tonight's hired teammate goes by when he is not plain Mate (src/view/looks.ts `crewOn`). */
export const hired = { name: '' };

/** A rider's name as the sim has it ('You', a rival from the roster, the gang's 'Thug', the hired 'Mate'), for the screen. */
export function riderLabel(name: string): string {
  if (name === 'You') return t('you');
  if (name === C.GANG.name) return t('thugName');
  if (name === C.WING.name) return hired.name || t('mateName');
  const i = C.ROSTER.findIndex((r) => r.name === name);
  return i < 0 ? name : t(`rival${i}` as Key);
}
