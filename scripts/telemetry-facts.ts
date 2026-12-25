// Playgama's side of the same events, read as the collector's sessions (P03). The console's
// `get_game_telemetry_session_facts` answers a page of sessions as JSON; saved to a file, a page is read here.
//
// Two things are not what the collector gives. Every event carries the time its batch went out, not its own, and
// a batch goes every 30 s; and inside a batch the events stand in the order of their names. So the time is put
// back from the events that say it themselves (`first_input.ms`, `tutorial_step.sec`), and the order from the
// race each belongs to. Both are good to about 30 s, which is what a reading of the opening needs and no more.
import type { WireEvent } from '../server/wire.ts';
import type { Fields, Session } from './telemetry-read.ts';

interface Fact {
  name: string;
  offset_ms: number;
  fields?: Fields;
}
export interface FactSession {
  session_ref: string;
  user_ref?: string;
  platform_id?: string;
  session_start: string;
  chunks: { chunk_index: number; facts: Fact[] }[];
}
export interface FactPage {
  sessions: FactSession[];
}

/** A session, and the host it ran on where the source says (`playgama`, `qa_tool`, `mock` ...). */
export interface Hosted extends Session {
  host?: string;
}

/** Seconds since the page started, for the few events that carry it. */
export function clock({ name, fields: d = {} }: Fact): number | undefined {
  if (name === 'first_input' || name === 'game_loaded') return typeof d.ms === 'number' ? d.ms / 1000 : undefined;
  if (name === 'tutorial_step' || name === 'tutorial_completed' || name === 'session_end')
    return typeof d.sec === 'number' ? d.sec : undefined;
  return undefined;
}

/** Where an event stands among those of its batch: by the race it belongs to, the leaving last. */
function rank({ name, fields: d = {} }: Fact): number {
  if (name === 'game_loaded') return -3;
  if (name === 'first_input') return -2;
  if (name === 'session_end') return 1e6;
  if (d.reason === 'abandon') return 1e6 - 1; // sent by the leaving itself (src/telemetry.ts)
  const race = Number(d.career_race ?? -1);
  if (race < 0) return -1;
  // `career_race` is the race about to be run on a start, and the races behind one on everything after it
  const after = { progression_started: 0, garage_opened: 1.2, garage_closed: 1.4 }[name] ?? 1;
  return race * 2 + after;
}

export function fromFacts(page: FactPage): Hosted[] {
  return page.sessions.map((s) => {
    const facts = [...s.chunks].sort((a, b) => a.chunk_index - b.chunk_index).flatMap((c) => c.facts);
    // How long after the page started the first batch went: an event is never later than the batch it is in.
    const lag = Math.max(0, ...facts.map((f) => (clock(f) ?? 0) - f.offset_ms / 1000));
    const t0 = Date.parse(s.session_start);
    const evs = facts
      .map((f, n) => ({ f, n, r: rank(f), c: clock(f) ?? Number.POSITIVE_INFINITY }))
      .sort((a, b) => a.f.offset_ms - b.f.offset_ms || a.r - b.r || (a.c < b.c ? -1 : a.c > b.c ? 1 : a.n - b.n))
      .map(({ f }, i): WireEvent => {
        const at = clock(f) ?? f.offset_ms / 1000 + lag;
        return { e: f.name, i, s: Math.round(at * 10) / 10, t: t0 + f.offset_ms, d: f.fields ?? {} };
      });
    const build = evs.find((e) => e.d && 'build' in e.d)?.d?.build;
    return {
      sid: s.session_ref,
      uid: s.user_ref,
      v: String(build ?? '?'),
      batches: new Set<number>(),
      evs,
      host: s.platform_id,
    };
  });
}
