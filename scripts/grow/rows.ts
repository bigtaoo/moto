// Finished lives turned into rows: what each class sells, where the walls were, and averages over several
// one-hour players (G00). One life is a string of lucky and unlucky cups: its ratio at the
// end of a class moves by a tenth either way, so the tables of the plan (§3.2, §3.5, §3.6) are read off many: thirty-two.

import { ladder } from './licence';
import { CLASS_NAMES, PER_HOUR, PRICE, type State } from './model';

/** Every wait for the next cup to become a fight. */
export function walls(s: State): { at: number; wait: number; cls: number }[] {
  const cups = ladder(s).cups;
  return cups
    .slice(1)
    .map((c, i) => ({ at: cups[i].at, wait: Math.max(0, (c.ready < 0 ? c.at : c.ready) - cups[i].at), cls: c.cls }));
}

export interface Sinks {
  cls: number;
  earned: number;
  by: Record<string, number>;
  share: number;
  ratio: number;
}

/** What one class pays and what it sells: sinks with an end at their full price, the rest at what was spent. */
export function sinks(s: State): Sinks[] {
  const out: Sinks[] = [];
  for (let cls = 0; cls < PRICE.length; cls++) {
    if (!s.book.ends[cls]) continue;
    const by: Record<string, number> = { ...s.book.spent[cls] };
    for (const d of s.depts) Object.assign(by, d.room?.(s, cls) ?? {});
    const all = Object.values(by).reduce((a, b) => a + b, 0);
    out.push({ cls, earned: s.book.earned[cls], by, share: all / s.book.earned[cls], ratio: s.book.ends[cls].ratio });
  }
  return out;
}

/** One row a class: when it is reached, and what its last race finds. */
export interface ClassRow {
  cls: number;
  /** Hours at which the class is entered, and how many of the lives got to it. */
  at: number;
  lives: number;
  /** Hours at which those that finished it did. */
  done: number;
  /** At the end of the class: the foe's multiplier, the power ratio, metres a second over the garage's best. */
  foe: number;
  ratio: number;
  top: number;
  /** Attack and defence, averaged, by department. */
  parts: Record<string, number>;
  earned: number;
  share: number;
  /** Share of the class's income each sink could take. */
  by: Record<string, number>;
}

const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : Number.NaN);
function mix(xs: Record<string, number>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of xs) for (const [k, v] of Object.entries(x)) out[k] = (out[k] ?? 0) + v / xs.length;
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]));
}

/** The classes at least half of the lives finished, and the entry hour of the next. */
export function classRows(lives: State[]): ClassRow[] {
  const money = lives.map(sinks);
  return CLASS_NAMES.flatMap((_, cls) => {
    const in_ = lives.filter((s) => s.book.reached[cls] !== undefined);
    if (in_.length * 2 < lives.length) return [];
    const ends = lives.flatMap((s) => s.book.ends[cls] ?? []);
    const cash = money.flatMap((m) => m.find((r) => r.cls === cls) ?? []);
    return {
      cls,
      at: mean(in_.map((s) => s.book.reached[cls] / PER_HOUR)),
      lives: ends.length,
      done: mean(ends.map((e) => e.at / PER_HOUR)),
      foe: mean(ends.map((e) => e.foe)),
      ratio: mean(ends.map((e) => e.ratio)),
      top: mean(ends.map((e) => e.power.top)),
      parts: mix(ends.map((e) => e.parts)),
      earned: mean(cash.map((r) => r.earned)),
      share: mean(cash.map((r) => r.share)),
      by: mix(cash.map((r) => Object.fromEntries(Object.entries(r.by).map(([k, v]) => [k, v / r.earned])))),
    };
  });
}

/** The snapshot at 100 hours, or the last one of a shorter life. */
const at100 = (s: State) => s.book.shots.filter((x) => x.at <= 100 * PER_HOUR + 1).slice(-1)[0];

/** How far each line is after 100 hours, and what an hour brought until then. */
export function lineRows(lives: State[]): { name: string; done: number; of: number }[] {
  const last = lives.map((s) => at100(s).lines);
  return last[0].map((l, i) => ({ name: l.name, of: l.of, done: mean(last.map((x) => x[i].done)) }));
}
export const perHour = (lives: State[], what: 'cards' | 'gear' | 'data'): number =>
  mean(lives.map((s) => ((at100(s).got[what] ?? 0) / at100(s).at) * PER_HOUR));

/** The longest wait for a beatable cup from class B on in the first 100 hours, life by life. */
export const longestWalls = (lives: State[]): number[] =>
  lives.map((s) => Math.max(0, ...walls(s).map((w) => (w.cls >= 2 && w.at <= 100 * PER_HOUR ? w.wait : 0))) / PER_HOUR);
