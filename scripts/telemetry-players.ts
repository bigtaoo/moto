// One player at a time over all of their sessions (§3.3.219): how far the career got, what was bought and where,
// and the place they were last seen. Read by scripts/telemetry-trace.ts.
import { labMark } from './telemetry-lab.ts';
import { ending, own, type Session } from './telemetry-read.ts';

/** When a session began, by the player's own clock; 0 for one with nothing in it. */
export const began = (s: Session): number => (s.evs.length ? Math.min(...s.evs.map((e) => e.t)) : 0);

/** Each player's sessions in the order they began, the players by their first. No save read is a player of its own. */
export function byPlayer(all: Session[]): Session[][] {
  const by = new Map<string, Session[]>();
  for (const s of [...all].sort((a, b) => began(a) - began(b))) {
    const who = s.uid ?? s.sid;
    by.set(who, [...(by.get(who) ?? []), s]);
  }
  return [...by.values()];
}

/** Races a career had ridden by the end of these, at least: side races say nothing until the next cup race or
 *  the next session's `career`, which is a bucket (its lower end is taken). */
export function races(ss: Session[]): number {
  let n = 0;
  for (const s of ss)
    for (const { e, d } of s.evs) {
      const at = Number(d?.career_race ?? 0) - (e === 'progression_started' ? 1 : 0);
      n = Math.max(n, at, Number.parseInt(String(d?.career ?? 0), 10) || 0);
    }
  return n;
}

/** The purchases that carry a `price`, by where they are made. Paints, hats and backs are paid from the show
 *  purse; the price is what left the two purses together. */
export const SHOPS: Readonly<Record<string, string>> = {
  upgrade_purchased: 'garage',
  tune_bought: 'garage',
  repair_bought: 'garage',
  weapon_bought: 'garage',
  ride_chosen: 'shop',
  paint_chosen: 'shop',
  hat_chosen: 'shop',
  back_chosen: 'shop',
  pit_bought: 'pit',
  deal_signed: 'pit',
};

/** What went out, by place: the shops above, and the lab's departments by their `wallet` (cash under the
 *  department's name, anything else beside it: `mods cards`). A source's sum in one event is already net. */
export function spent(ss: Session[]): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (k: string, n: number): void => {
    if (n > 0) out[k] = (out[k] ?? 0) + n;
  };
  for (const s of ss)
    for (const e of s.evs) {
      const d = own(e);
      if (SHOPS[e.e]) add(SHOPS[e.e], Number(d.price ?? 0));
      if (e.e !== 'wallet') continue;
      const dept = String(d.src).split('.')[0];
      for (const [k, v] of Object.entries(d)) if (typeof v === 'number') add(k === 'cash' ? dept : `${dept} ${k}`, -v);
    }
  return out;
}

const day = (s: Session): string => new Date(began(s)).toISOString().slice(0, 10);

export function playersReport(all: Session[]): string[] {
  const out: string[] = [];
  const players = byPlayer(all);
  for (const ss of players) {
    const last = ss[ss.length - 1];
    const days = [...new Set([day(ss[0]), day(last)])].join(' to ');
    out.push(
      `  ${(last.uid ?? `(${last.sid})`).padEnd(12)}  ${String(ss.length).padStart(2)} sessions  ${days.padEnd(24)}  ` +
        `${String(races(ss)).padStart(3)} races  ${labMark(last).padEnd(13)}  last: ${ending(last)}`,
    );
    const cost = Object.entries(spent(ss)).sort((a, b) => b[1] - a[1]);
    if (cost.length) out.push(`                spent: ${cost.map(([k, n]) => `${k} ${n}`).join(', ')}`);
  }
  return out.length ? [`players (${players.length}), by the day they came`, ...out] : [];
}
