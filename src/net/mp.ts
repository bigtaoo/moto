// T16 (§3.3.141): a multiplayer race from the menu's side: connect, wait in a room, race, and come back to
// the title card when it is over or the connection is lost for good. The whole net chunk hangs off this
// file; nothing on the first screen imports it (src/main.ts fetches it only when asked).
//
// T17 builds the screens on top. Until then the entry is for testing: `?mp=quick|create|<room code>` in the
// address (with `&relay=ws://127.0.0.1:8799` for a local server, `&go=N` for a creator who starts the room
// once N are in) or `__game.mp(...)` from the console. What happens is told through `on(status)`.

import type { RaceStart, ServerMsg } from '../../server/mpProtocol';
import { SIM_VERSION } from '../sim/config';
import type { RaceRun, NetDrive } from '../app/race';
import type { Save } from '../meta';
import { netOpts } from './opts';
import { NetRace } from './netRace';
import { Session, type EndWhy } from './session';

/** The relay on the collector. */
export const RELAY = 'wss://dx.gamestao.com';
/** After the picture reaches the end, this long before the title card (T17's results go here). */
const AFTER_MS = 4000;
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
      startsIn: number;
    }
  | { kind: 'racing'; seat: number; humans: number; code: string }
  | { kind: 'reconnecting' }
  | { kind: 'back' }
  | { kind: 'seat'; seat: number; state: 'off' | 'back' | 'gone' }
  /** The relay ended the race: everyone finished, the hashes came apart, or the time ran out. */
  | { kind: 'over'; reason: 'finish' | 'desync' | 'cap'; tick: number }
  /** The connection ended for good: back to the title card. */
  | { kind: 'ended'; why: EndWhy }
  | { kind: 'error'; code: string };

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
  private start: (RaceStart & { key: string }) | null = null;
  private listeners: ((s: MpStatus) => void)[] = [];
  private goAt = 0;
  private leaving: ReturnType<typeof setTimeout> | undefined;
  private readonly hidden = (): void => {
    if (document.hidden) this.net?.release();
  };
  status: MpStatus = { kind: 'connecting' };
  report: DesyncReport | null = null;

  constructor(
    private readonly host: MpHost,
    relay = RELAY,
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

  on(fn: (s: MpStatus) => void): () => void {
    this.listeners.push(fn);
    return () => (this.listeners = this.listeners.filter((f) => f !== fn));
  }

  quick(): void {
    this.session.open({ type: 'quick' });
  }

  /** A room of one's own; with `goAt`, started as soon as that many are in it. */
  create(goAt = 0): void {
    this.goAt = goAt;
    this.session.open({ type: 'create' });
  }

  join(code: string): void {
    this.session.open({ type: 'join', code: code.toUpperCase() });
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
    this.status = s;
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
        if (m.reason === 'desync') this.keepReport(m.tick);
        this.tell({ kind: 'over', reason: m.reason, tick: m.tick });
        this.session.close();
        // a finished race plays on to its end on screen; one that came apart or ran out is left at once
        if (m.reason !== 'finish') this.later(0);
        break;
      case 'error':
        this.tell({ kind: 'error', code: m.code });
        break;
      case 'rooms':
        break;
    }
  }

  private begin(s: RaceStart & { key: string }): void {
    const { race } = this.host;
    this.start = s;
    race.buildNet(this.host.save(), netOpts(s, this.host.len), s.seat);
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
    console.warn(
      `multiplayer: the race came apart from the others at tick ${tick}; report in localStorage ${REPORT_KEY}`,
    );
  }

  // NetDrive: the Director's frame and the race's end

  frame(now: number, dt: number): void {
    this.session.watch();
    this.net?.frame(now, dt);
  }

  over(): void {
    this.later(AFTER_MS);
  }

  dispose(): void {
    clearTimeout(this.leaving);
    document.removeEventListener('visibilitychange', this.hidden);
    this.session.leave();
    this.net?.dispose();
    this.net = null;
  }
}
