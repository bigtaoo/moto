// The crash lab (试验所) in the collector's sessions (§3.3.209): the player's class and power, which
// departments were opened, what was done in them, and what each source gave and took. Read by
// scripts/telemetry-trace.ts; held still, like the rest of a read, by scripts/telemetry-lab.test.ts.
import { byPlayer, races } from './telemetry-players.ts';
import { median, own, type Session } from './telemetry-read.ts';

/** The events only the lab sends. The test holds this against the code. `lab_open` and `wallet` are told
 *  apart by their `dept` and `src`; the others are counted by name. */
export const LAB_EVENTS: ReadonlySet<string> = new Set([
  'box_open',
  'class_exam',
  'class_up',
  'crew_contract',
  'crew_post',
  'crew_signed',
  'deal_done',
  'gap_shown',
  'gear_line',
  'gear_merge',
  'gear_up',
  'hunt_end',
  'idle_take',
  'lab_open',
  'league_week',
  'lv_up',
  'market_buy',
  'market_draw',
  'news_open',
  'plate_up',
  'rally_end',
  'rally_mod',
  'rally_start',
  'res_buy',
  'side_start',
  'skip_cup',
  'star_up',
  'tower_floor',
  'train_up',
  'train_wash',
  'trophy_back',
  'trophy_lv',
  'trophy_medal',
  'wallet',
]);

type Purse = Record<string, number>;

/** What the last event that said so says of the player: the fields move within a session. */
function last(s: Session, field: string): number | undefined {
  for (let i = s.evs.length - 1; i >= 0; i--) {
    const v = s.evs[i].d?.[field];
    if (typeof v === 'number') return v;
  }
  return undefined;
}

/** `C2 3300 held`: class (0 is D), power, and whether the rivals are under the class. Empty for a build from
 *  before these fields; the class alone until the lab's rules are in. */
export function labMark(s: Session): string {
  const cls = last(s, 'lab_cls');
  if (cls === undefined) return '';
  const power = last(s, 'lab_power');
  return `C${cls}${power === undefined ? '' : ` ${power}`}${last(s, 'lab_held') ? ' held' : ''}`;
}

export interface LabSeen {
  /** Pages opened, by department. */
  opened: Record<string, number>;
  /** The lab's other events, by name. */
  did: Record<string, number>;
  /** What each wallet source gave (or took: negative), net. */
  purse: Record<string, Purse>;
  /** Seconds on its pages between two races. */
  sec: number;
  /** Races that went without its rules, because they had not come in time. */
  bare: number;
  /** The page the session was left on, if it was one of the lab's. */
  left?: string;
}

export function labSeen(s: Session): LabSeen {
  const l: LabSeen = { opened: {}, did: {}, purse: {}, sec: 0, bare: 0 };
  for (const e of s.evs) {
    const d = own(e);
    if (e.e === 'progression_started') {
      l.sec += Number(d.lab_sec ?? 0);
      l.bare += d.bare === true ? 1 : 0;
    } else if (e.e === 'session_end') {
      // one is sent on every hide, so the last one is where they left
      l.left = String(d.reason).startsWith('lab_') ? String(d.reason) : undefined;
    } else if (e.e === 'lab_open') {
      const dept = String(d.dept);
      l.opened[dept] = (l.opened[dept] ?? 0) + 1;
    } else if (e.e === 'wallet') {
      const p = (l.purse[String(d.src)] ??= {});
      for (const [k, v] of Object.entries(d)) if (typeof v === 'number' && v) p[k] = (p[k] ?? 0) + v;
    } else if (LAB_EVENTS.has(e.e)) {
      l.did[e.e] = (l.did[e.e] ?? 0) + 1;
    }
  }
  return l;
}

/** One session's, for the head of its trace: what `labMark` leaves out. */
export function labLine(s: Session): string {
  const l = labSeen(s);
  const list = (r: Record<string, number>) =>
    Object.entries(r)
      .map(([k, n]) => (n > 1 ? `${k} x${n}` : k))
      .join(', ');
  return [
    Object.keys(l.opened).length ? `opened ${list(l.opened)}` : '',
    Object.keys(l.did).length ? `did ${list(l.did)}` : '',
    l.sec ? `${l.sec}s on its pages` : '',
    l.bare ? `${l.bare} race(s) without the rules` : '',
  ]
    .filter(Boolean)
    .join('; ');
}

interface Tally {
  times: number;
  sessions: number;
  players: number;
}

export interface LabAll {
  /** Sessions a page of the lab was opened in, and the players behind them. */
  sessions: number;
  players: number;
  /** Players who could have: the lab is there from the second race on (LOBBY_AT, src/opens.ts; the fourth before §3.3.273). */
  could: number;
  events: Map<string, Tally>;
  purse: Record<string, Purse>;
}

/** §3.3.219: opened, not paid by. `wallet` and the levels come to everyone who rides, so counting any event of
 *  the lab's put players in it who had never seen a page. */
const used = (s: Session): boolean => s.evs.some((e) => e.e === 'lab_open');
const LAB_AT = 2;
const players = (ss: Session[]): number => new Set(ss.map((s) => s.uid ?? s.sid)).size;

/** Its events over every session, and how many of the players who could have been inside were. */
export function labAll(all: Session[]): LabAll {
  const ss = all.filter(used);
  const could = byPlayer(all).filter((p) => p.some(used) || races(p) >= LAB_AT).length;
  const by = new Map<string, { n: number; in: Session[] }>();
  const purse: LabAll['purse'] = {};
  for (const s of all) {
    const l = labSeen(s);
    const opened = Object.entries(l.opened).map(([k, n]): [string, number] => [`open ${k}`, n]);
    for (const [k, n] of [...opened, ...Object.entries(l.did)]) {
      const t = by.get(k) ?? { n: 0, in: [] };
      by.set(k, { n: t.n + n, in: [...t.in, s] });
    }
    for (const [src, p] of Object.entries(l.purse)) {
      const to = (purse[src] ??= {});
      for (const [k, v] of Object.entries(p)) to[k] = (to[k] ?? 0) + v;
    }
  }
  const events = new Map(
    [...by]
      .map(([k, t]): [string, Tally] => [k, { times: t.n, sessions: t.in.length, players: players(t.in) }])
      .sort((a, b) => b[1].players - a[1].players || b[1].times - a[1].times),
  );
  return { sessions: ss.length, players: players(ss), could, events, purse };
}

/** The lab's section of the summary, line by line; nothing at all where nobody got that far. */
export function labReport(all: Session[]): string[] {
  const l = labAll(all);
  if (!l.could && !l.events.size && !Object.keys(l.purse).length) return [];
  const ss = all.filter(used);
  const powers = ss.map((s) => last(s, 'lab_power')).filter((p) => p !== undefined);
  const held = ss.filter((s) => last(s, 'lab_held')).length;
  const bare = all.reduce((n, s) => n + labSeen(s).bare, 0);
  const out = [
    `lab: opened by ${l.players} of the ${l.could} players with ${LAB_AT} races or more (${l.sessions} sessions)` +
      `${powers.length ? `, median power ${Math.round(median(powers))}, ${held} held back` : ''}`,
  ];
  for (const [k, t] of l.events)
    out.push(`  ${k.padEnd(16)} ${String(t.players).padStart(3)} players  ${String(t.times).padStart(4)} times`);
  if (Object.keys(l.purse).length) out.push('  net by source');
  for (const [src, p] of Object.entries(l.purse).sort(([a], [b]) => a.localeCompare(b)))
    out.push(
      `    ${src.padEnd(16)} ${Object.entries(p)
        .map(([k, v]) => `${k} ${v}`.padEnd(14))
        .join(' ')}`.trimEnd(),
    );
  if (bare) out.push(`  ${bare} race(s) went without the rules`);
  return out;
}
