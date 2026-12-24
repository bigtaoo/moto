// What the player reads for a division, a season, a stage and a rider (S05). The sim keeps its English
// names as ids: telemetry and the platform's level events still send those, so old data lines up.
// Everything the player sees goes through here and the language packs.

import { t, type Key } from './i18n';
import * as C from './sim/config';
import * as L from './sim/ladder';

/** A division (zone) by index, in the player's language. */
export const divName = (div: number): string => t(`div${Math.max(0, Math.min(L.DIVISIONS.length - 1, div))}` as Key);

/** A season (tier) by index, in the player's language. */
export const tierName = (tier: number): string => t(`tier${Math.max(0, Math.min(L.TIERS.length - 1, tier))}` as Key);

/** A stage as `L.stage(div, tier, plus)` would name it: the zone, its season after the first, and the endless `+n`. */
export function stageName(div: number, tier: number, plus = 0): string {
  const ti = Math.max(0, Math.min(L.TIERS.length - 1, tier));
  const n = ti === L.TIERS.length - 1 ? Math.max(0, Math.floor(plus)) : 0;
  return (ti ? t('stageOf', { t: tierName(ti), d: divName(div) }) : divName(div)) + (n ? ` +${n}` : '');
}

/**
 * The name of a stage the sim already built (a world's `div`), with the division index the world keeps
 * (`divIndex`) rather than a guess from the stage. The endless count is the ` +n` that `L.stage` puts on the
 * name; names.test pins that format for every stage, so a change to it fails there, not on the screen.
 */
export function stageLabel(st: L.Stage, div: number): string {
  const plus = / \+(\d+)$/.exec(st.name);
  return stageName(div, st.tier, plus ? Number(plus[1]) : 0);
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
