// G13: the crew's record in the save (`save.lab.crew`), read field by field: one that came in broken costs that
// field and nothing else. Light on purpose: the garage's pit tab and the race's paint shop (src/view/looks.ts)
// ask here who rides.
//
//   { signed: [1, 7], mate: true, wing: 7, sup: [1, 0], feuds: [0, 3, 1, ...], seen: { n, id }, cup: { ko, rode } }

import type { Save } from '../../meta';
import { riderLabel } from '../../names';
import { ROSTER } from '../../sim/config';
import { levelOf } from '../archive/levels';
import type { LabSave } from '../core/dept';
import { coreOf, count, isRec, part } from '../core/state';
import { CREW, MATE, MATE_AT, RIVALS, SETTLED } from './table';

/** Where someone works. */
export type Post = 'wing' | 'sup0' | 'sup1';

export interface Crew {
  /** The rivals under contract, in the order they signed. */
  signed: number[];
  /** Whether Mate has been written in; `memberOf` is what counts. */
  mate: boolean;
  /** Who rides when a wingman is hired. */
  wing: number;
  /** The two in support, 0 for a free spot: Mate has nothing to give there. */
  sup: [number, number];
  /** Scores settled, by rider id (0 unused). Outlives a rebuilt career, whose feuds start over. */
  feuds: number[];
  /** `save.feud` as the last race left it: how many were broken, and who the nemesis was. */
  seen: { n: number; id: number };
  /** The cup being run: times each rider was knocked off, and whether the wingman rode in it. */
  cup: { ko: number[]; rode: boolean };
}

const raw = (save: Save): Record<string, unknown> => (isRec(save.lab.crew) ? save.lab.crew : {});
const rival = (v: unknown): v is number => RIVALS.includes(v as number);
const tally = (v: unknown): number[] => CREW.map((i) => (i && Array.isArray(v) ? (count(v[i]) ?? 0) : 0));

/** The record as it reads, a copy: changing it changes nothing (`write` does). */
export function crewOf(s: LabSave): Crew {
  const r = raw(s as Save);
  const signed = [...new Set(Array.isArray(r.signed) ? r.signed : [])].filter(rival);
  const wing = signed.includes(r.wing as number) ? (r.wing as number) : MATE;
  const at = (i: number, not: number): number => {
    const id = Array.isArray(r.sup) ? (r.sup[i] as number) : 0;
    return signed.includes(id) && id !== wing && id !== not ? id : 0;
  };
  const first = at(0, 0);
  const seen = isRec(r.seen) ? r.seen : {};
  const cup = isRec(r.cup) ? r.cup : {};
  return {
    signed,
    mate: r.mate === true,
    wing,
    sup: [first, at(1, first)],
    feuds: tally(r.feuds),
    seen: { n: count(seen.n) ?? s.feud.broken, id: rival(seen.id) ? seen.id : 0 },
    cup: { ko: tally(cup.ko), rode: cup.rode === true },
  };
}

/** Put `c` in the save. A newer build's own fields stay. */
export function write(save: LabSave, c: Partial<Crew>): void {
  Object.assign(part(save as Save, 'crew'), c);
}

/**
 * Whether Mate is one of them: hired once in the pit, or grown up enough to have earned him. A career older than
 * the lab has him too: a hire used to leave nothing behind once its race was run, so there is no telling the
 * ones who hired from the ones who did not, and the ones who did are not to find him gone.
 */
export const mateIn = (s: LabSave): boolean =>
  raw(s as Save).mate === true ||
  s.pit.mate === true ||
  s.pit.hired === true ||
  levelOf(s as Save) >= MATE_AT ||
  coreOf(s as Save).played > 0;

/** Whether `id` is in the crew. */
export const memberOf = (s: LabSave, id: number): boolean => (id === MATE ? mateIn(s) : crewOf(s).signed.includes(id));

/** Whether `id` has a contract on the table, not signed yet. */
export const waits = (s: LabSave, id: number): boolean => {
  const c = crewOf(s);
  return id !== MATE && c.feuds[id] >= SETTLED && !c.signed.includes(id);
};

/** Who rides beside the player when a wingman is hired. */
export const wingOf = (s: LabSave): number => crewOf(s).wing;

/** What a rival's twin goes by on the road, where the rival himself is about too. Mate has no twin: ''. */
export const twinName = (id: number): string => (id ? `${riderLabel(ROSTER[id - 1].name)} #2` : '');

/** Where `id` works, or null. */
export function postOf(s: LabSave, id: number): Post | null {
  const { wing, sup } = crewOf(s);
  if (id === wing) return 'wing';
  return id && id === sup[0] ? 'sup0' : id && id === sup[1] ? 'sup1' : null;
}
