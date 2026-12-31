// T16 (§3.3.141): a multiplayer race from the menu's side: connect, wait in a room, race, and come back to
// the title card when it is over or the connection is lost for good. The whole net chunk hangs off this
// file; nothing on the first screen imports it (src/main.ts fetches it only when asked).
//
// T17 (§3.3.142) draws the screens on top: the page (mpPage.ts) lists the rooms and picks one on the same
// socket, the lobby counts down, the results (mpResults.ts) pay, and the notices (mpNotes.ts) tell what the
// connection does. `__game.mp(...)` still starts one from the console (quick, create or a room code).
// What happens is told through `on(status)`.

import type { Look, RaceStart, RoomInfo, ServerMsg } from '../../server/mpProtocol';
import { SIM_VERSION } from '../sim/config';
import type { RaceRun, NetDrive } from '../app/race';
import type { Save } from '../meta';
import { netOpts } from './opts';
import { NetRace } from './netRace';
import { Session, type EndWhy } from './session';
import { relayBase } from './relay';
import * as funnel from '../funnel';

/** After the picture reaches the end, this long before the results (the finish line's own beat). */
const AFTER_MS = 2500;
/** Where a race that came apart from the others leaves its report. */
export const REPORT_KEY = 'db.mpReport';

/** What the rest of the game lends a multiplayer race. */
export interface MpHost {
  race: RaceRun;
  save(): Save;
  /** On a race screen and not paused: the hands count. */
  racing(): boolean;
  /** Into the race just built (Director.startNet). */
  startNet(): void;
  /** Back to the title card (Director.home). */
  home(): void;
  /** ?len=: every client of a test room must give the same. */
  len?: number;
  /** T17: the race is over and its picture has reached the end: the results (src/net/mpResults.ts). */
  results?(mp: Mp, reason: 'finish' | 'cap'): void;
}

/** What a multiplayer race says as it goes, for the screens T17 draws. */
export type MpStatus =
  | { kind: 'connecting' }
  | {
      kind: 'lobby';
      code: string;
      you: number;
      host: boolean;
      humans: number;
      /** T17: everyone's handle, in the order they came in (the host first); `you` is this client's. */
      tags: number[];
      startsIn: number;
    }
  /** T17: the open rooms, the answer to list() (not kept as `status`: the page draws it and moves on). */
  | { kind: 'rooms'; rooms: RoomInfo[] }
  | { kind: 'racing'; seat: number; humans: number; code: string }
  | { kind: 'reconnecting' }
  | { kind: 'back' }
  | { kind: 'seat'; seat: number; state: 'off' | 'back' | 'gone' }
  /** The relay ended the race: everyone finished, the hashes came apart, or the time ran out. */
  | { kind: 'over'; reason: 'finish' | 'desync' | 'cap'; tick: number }
  /** The connection ended for good: back to the title card. */
  | { kind: 'ended'; why: EndWhy }
  | { kind: 'error'; code: string }
  /** T17: the race is off the screen (the title card, another race): whatever drew over it goes too. */
  | { kind: 'closed' };

/** A race whose hashes came apart from the others': everything needed to play it again and find where. */
export interface DesyncReport {
  v: number;
  at: string;
  seat: number;
  tick: number;
  hashes: { tick: number; h: string }[];
  /** As `__game.replay()` gives it (src/sim/replay.ts). */
  replay: unknown;
}

export class Mp implements NetDrive {
  private readonly session: Session;
  private net: NetRace | null = null;
  start: (RaceStart & { key: string }) | null = null;
  /** T17: how the race ended, once the relay said so. */
  end: 'finish' | 'desync' | 'cap' | null = null;
  private listeners: ((s: MpStatus) => void)[] = [];
  private goAt = 0;
  private leaving: ReturnType<typeof setTimeout> | undefined;
  private readonly hidden = (): void => {
    if (document.hidden) this.net?.release();
  };
  status: MpStatus = { kind: 'connecting' };
  report: DesyncReport | null = null;
  /** T17: run after each frame of the race (the edge arrows, src/net/mpEdges.ts). */
  onFrame: (() => void) | null = null;

  constructor(
    private readonly host: MpHost,
    relay = relayBase(),
  ) {
    this.session = new Session(relay.replace(/\/+$/, ''), {
      msg: (m) => this.msg(m),
      reconnecting: () => this.tell({ kind: 'reconnecting' }),
      back: () => this.tell({ kind: 'back' }),
      end: (why) => this.ended(why),
    });
    this.session.last = () => this.net?.last ?? 0;
  }

  /** The race's own hashes so far, every `hashEvery` ticks, the latest last (what the relay compares). */
  get hashes(): readonly { tick: number; h: string }[] {
    return this.net?.hashes ?? [];
  }

  /** §3.3.277: where the human in `seat` came, as the race ended (0 with no race). */
  readonly placeOf = (seat: number): number => this.net?.placeOf(seat) ?? 0;

  on(fn: (s: MpStatus) => void): () => void {
    this.listeners.push(fn);
    return () => (this.listeners = this.listeners.filter((f) => f !== fn));
  }

  /** T17: ask for the open rooms (on the socket there is, or a new one); the answer comes as `rooms`. */
  list(): void {
    this.session.ask({ type: 'list' });
  }

  quick(): void {
    this.session.ask({ type: 'quick', look: this.look() });
  }

  /** A room of one's own; with `goAt`, started as soon as that many are in it. */
  create(goAt = 0): void {
    this.goAt = goAt;
    this.session.ask({ type: 'create', look: this.look() });
  }

  join(code: string): void {
    this.session.ask({ type: 'join', code: code.toUpperCase(), look: this.look() });
  }

  /** §3.3.144: what this player rides in, for the others' screens: three indices, nothing else. */
  private look(): Look {
    const s = this.host.save();
    return [s.paint.cur, s.hat.cur, s.back.cur];
  }

  /** T17: leave the room or the page before any race: the socket closes, nothing else happens. */
  close(): void {
    this.session.leave();
  }

  /** The room's creator starts it before its clock does. */
  go(): void {
    this.session.send({ type: 'go' });
  }

  /** Dev: the network goes away for `ms`, as on a train. */
  outage(ms: number): void {
    this.session.outage(ms);
  }

  /** Leave on purpose (the menu's quit): the seat is given up and the title card comes back. */
  quit(): void {
    this.session.leave();
    this.host.home();
  }

  private tell(s: MpStatus): void {
    if (s.kind !== 'rooms') this.status = s;
    for (const f of this.listeners) f(s);
  }

  private msg(m: ServerMsg): void {
    switch (m.type) {
      case 'lobby':
        this.tell({
          kind: 'lobby',
          code: m.code,
          you: m.you,
          host: m.host,
          humans: m.tags.length,
          tags: m.tags,
          startsIn: m.startsIn,
        });
        if (m.host && this.goAt > 0 && m.tags.length >= this.goAt) {
          this.goAt = 0;
          this.go();
        }
        break;
      case 'start':
        this.begin(m);
        break;
      case 'frames':
        this.net?.add(m);
        break;
      case 'resync':
        // a resume: the log since the last tick this client had. A tab that was reloaded has no race to
        // go on with and would need the whole log from tick 0 (T17's to decide whether to offer it)
        this.net?.add(m);
        break;
      case 'seat':
        this.tell({ kind: 'seat', seat: m.seat, state: m.state });
        break;
      case 'over':
        this.end = m.reason;
        if (m.reason === 'desync') this.keepReport(m.tick);
        this.tell({ kind: 'over', reason: m.reason, tick: m.tick });
        // a finished race plays on to its end on screen; one that came apart is left at once, and one that
        // ran out of time goes to its results (T17) as a finish would, whatever the picture is doing
        if (m.reason === 'desync') this.later(0);
        else if (m.reason === 'cap') this.over();
        break;
      case 'error':
        this.tell({ kind: 'error', code: m.code });
        break;
      case 'rooms':
        this.tell({ kind: 'rooms', rooms: m.rooms });
        break;
    }
  }

  private begin(s: RaceStart & { key: string }): void {
    const { race } = this.host;
    this.start = s;
    race.buildNet(this.host.save(), netOpts(s, this.host.len), s.seat, s.tags, s.looks);
    funnel.event('mp_start', { humans: s.humans.length });
    this.net = new NetRace(race, s, {
      input: (tx, steer, bits) => this.session.send({ type: 'in', tx, steer, bits }),
      hash: (tick, h) => this.session.send({ type: 'hash', tick, h }),
      done: (tick, h) => this.session.send({ type: 'done', tick, h }),
      racing: () => this.host.racing(),
    });
    race.net = this;
    document.addEventListener('visibilitychange', this.hidden);
    this.host.startNet();
    this.tell({
      kind: 'racing',
      seat: s.seat,
      humans: s.humans.length,
      code: this.session.code,
    });
  }

  private ended(why: EndWhy): void {
    this.tell({ kind: 'ended', why });
    if (this.net) this.later(0);
  }

  /** Back to the title card in `ms`, unless something else took us there first. */
  private later(ms: number): void {
    clearTimeout(this.leaving);
    this.leaving = setTimeout(() => {
      if (this.host.race.net === this) this.host.home();
    }, ms);
  }

  private keepReport(tick: number): void {
    const net = this.net;
    if (!net || !this.start) return;
    const r: DesyncReport = {
      v: SIM_VERSION,
      at: new Date().toISOString(),
      seat: this.start.seat,
      tick,
      hashes: net.hashes.slice(),
      replay: this.host.race.recorder.finish(this.host.race.live),
    };
    this.report = r;
    try {
      localStorage.setItem(REPORT_KEY, JSON.stringify(r));
    } catch {
      // a full or a closed storage: the report stays on `__game.mpReport()` for this page
    }
    funnel.event('mp_desync', { tick });
    console.warn(
      `multiplayer: the race came apart from the others at tick ${tick}; report in localStorage ${REPORT_KEY}`,
    );
  }

  // NetDrive: the Director's frame and the race's end

  frame(now: number, dt: number): void {
    this.session.watch();
    this.net?.frame(now, dt);
    this.onFrame?.();
  }

  over(): void {
    clearTimeout(this.leaving);
    const end = this.end === 'cap' ? 'cap' : 'finish';
    this.leaving = setTimeout(() => {
      if (this.host.race.net !== this) return;
      if (this.host.results) this.host.results(this, end);
      else this.host.home();
    }, AFTER_MS);
  }

  dispose(): void {
    clearTimeout(this.leaving);
    document.removeEventListener('visibilitychange', this.hidden);
    this.session.leave();
    this.net?.dispose();
    this.net = null;
    this.tell({ kind: 'closed' });
    this.listeners = [];
  }
}
