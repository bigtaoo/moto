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

/** Cash put down for a chance of more (X07), by the event that says so: `out` is the field with what was put down,
 *  `back` the one with what came of it. A free race left half way has no `free_end`: its stake is gone. */
export const STAKES: Readonly<Record<string, { place: string; out?: string; back?: string }>> = {
  free_start: { place: 'free stake', out: 'stake' },
  free_end: { place: 'free stake', back: 'paid' },
  streak_mend: { place: 'streak mend', out: 'cost', back: 'paid' },
  rally_start: { place: 'rally stake', out: 'stake' },
  rally_end: { place: 'rally stake', back: 'back' },
};

/** The `wallet` source that `rally_start` has already told of. */
const TOLD = 'rally.stake';

function tally(): { sum: Record<string, number>; add: (k: string, n: number) => void } {
  const sum: Record<string, number> = {};
  return {
    sum,
    add: (k, n) => {
      if (n > 0) sum[k] = (sum[k] ?? 0) + n;
    },
  };
}

/** What came back of the stakes, by place. A streak mended for an ad cost nothing, so what it paid is not here. */
export function cameBack(ss: Session[]): Record<string, number> {
  const { sum, add } = tally();
  for (const s of ss)
    for (const e of s.evs) {
      const k = STAKES[e.e];
      const d = own(e);
      if (k?.back && !(k.out && !Number(d[k.out]))) add(k.place, Number(d[k.back] ?? 0));
    }
  return sum;
}

/** What went out, by place: the shops and the stakes above, and the lab's departments by their `wallet` (cash under
 *  the department's name, anything else beside it: `mods cards`). A source's sum in one event is already net; a stake
 *  is told whole, and what came of it is `cameBack`. */
export function spent(ss: Session[]): Record<string, number> {
  const { sum, add } = tally();
  for (const s of ss)
    for (const e of s.evs) {
      const d = own(e);
      if (SHOPS[e.e]) add(SHOPS[e.e], Number(d.price ?? 0));
      const k = STAKES[e.e];
      if (k?.out) add(k.place, Number(d[k.out] ?? 0));
      if (e.e !== 'wallet' || d.src === TOLD) continue;
      const dept = String(d.src).split('.')[0];
      for (const [k, v] of Object.entries(d)) if (typeof v === 'number') add(k === 'cash' ? dept : `${dept} ${k}`, -v);
    }
  return sum;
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
    for (const [said, sums] of [
      ['spent', spent(ss)],
      ['back', cameBack(ss)],
    ] as const) {
      const list = Object.entries(sums).sort((a, b) => b[1] - a[1]);
      if (list.length) out.push(`                ${said}: ${list.map(([k, n]) => `${k} ${n}`).join(', ')}`);
    }
  }
  return out.length ? [`players (${players.length}), by the day they came`, ...out] : [];
}
