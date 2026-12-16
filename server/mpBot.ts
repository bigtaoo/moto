// A fake multiplayer client and fake time, for the relay's tests and for mpDemo.ts (T15). Not part of
// the image: the box never runs it.
//
// `Bot` is a client with a stand-in for the sim: instead of racing it folds every confirmed input into
// a 32-bit hash, tick by tick, exactly the way a lockstep client folds them into its state. So every
// bot in a room ends up with the same hash only if the relay gave each of them the same inputs on the
// same ticks -- which is the whole job of the relay -- and a bot that resumes from a resync has to
// arrive at the same hash as the ones that never left.
import type { Cancel, Clock } from './mpClock.ts';
import type { ClientMsg, FrameBatch, NetInput, RaceStart, ServerMsg } from './mpProtocol.ts';

export interface BotOptions {
  /** The tick its "race" ends on: it reports `done` then. Every bot in a room should agree. */
  endAt?: number;
  /** Report a wrong hash at this tick, as a client whose sim went another way would. */
  lieAt?: number;
  /** Change its input every this many batches (seat-dependent pattern). 0: never send any. */
  every?: number;
}

export class Bot {
  /** Everything the server said, in order. */
  readonly got: ServerMsg[] = [];
  send: (msg: ClientMsg) => void = () => {};
  start: (RaceStart & { key: string }) | null = null;
  code = '';
  /** The last confirmed tick it has folded in. */
  tick = 0;
  hash = 0;
  /** Its hash at every HASH_EVERY tick, for the tests to compare. */
  readonly hashes = new Map<number, string>();
  private held = new Map<number, NetInput>();
  private gone = new Set<number>();
  private batches = 0;
  private readonly o: Required<BotOptions>;

  constructor(options: BotOptions = {}) {
    this.o = { endAt: 900, lieAt: -1, every: 4, ...options };
  }

  get over(): Extract<ServerMsg, { type: 'over' }> | undefined {
    return this.got.find((m) => m.type === 'over') as Extract<ServerMsg, { type: 'over' }> | undefined;
  }

  last<T extends ServerMsg['type']>(type: T): Extract<ServerMsg, { type: T }> | undefined {
    for (let i = this.got.length - 1; i >= 0; i--) if (this.got[i].type === type) return this.got[i] as never;
    return undefined;
  }

  /** Forget the race, as a reloaded page would: a resume from 0 has to rebuild all of it. */
  forget(): void {
    this.tick = 0;
    this.held = new Map();
    this.gone = new Set();
    this.hashes.clear();
    if (this.start) this.hash = this.start.seed;
  }

  receive(msg: ServerMsg): void {
    this.got.push(msg);
    if (msg.type === 'lobby') this.code = msg.code;
    if (msg.type === 'start') {
      this.start = msg;
      this.hash = msg.seed;
    }
    if (msg.type === 'resync') {
      this.start = { ...msg, key: this.start?.key ?? '' };
      if (this.tick === 0) this.hash = msg.seed;
      this.apply(msg);
    }
    if (msg.type === 'frames') {
      this.apply(msg);
      this.batches++;
      this.act();
    }
  }

  private act(): void {
    const s = this.start;
    if (!s || this.o.every <= 0 || this.over || this.tick >= this.o.endAt) return;
    if ((this.batches + s.seat) % this.o.every !== 0) return;
    const n = this.batches + s.seat * 7;
    this.send({ type: 'in', tx: ((n * 37) % 1201) - 600, steer: ((n * 53) % 255) - 127, bits: n % 3 });
  }

  /** Fold the confirmed ticks of a batch into the hash, one tick at a time. */
  private apply(b: FrameBatch): void {
    const s = this.start;
    if (!s) return;
    let i = 0;
    const ins = b.ins.filter((x) => x.tick > this.tick);
    const left = (b.left ?? []).filter((x) => x.tick > this.tick);
    for (let t = this.tick + 1; t <= b.to && t <= this.o.endAt; t++) {
      while (i < ins.length && ins[i].tick === t) this.held.set(ins[i].seat, ins[i++]);
      for (const l of left) if (l.tick === t) this.gone.add(l.seat);
      let h = this.hash ^ t;
      for (let seat = 0; seat < 8; seat++) {
        const x = this.gone.has(seat) ? undefined : this.held.get(seat);
        h = Math.imul(h ^ (x ? x.tx * 7 + x.steer * 3 + x.bits : seat), 16777619) >>> 0;
      }
      this.hash = h;
      this.tick = t;
      if (t % s.hashEvery === 0) {
        const hex = (t === this.o.lieAt ? h ^ 1 : h).toString(16).padStart(8, '0');
        this.hashes.set(t, hex);
        this.send({ type: 'hash', tick: t, h: hex });
      }
      if (t === this.o.endAt) this.send({ type: 'done', tick: t, h: h.toString(16).padStart(8, '0') });
    }
  }
}

/** Time that moves only when a test says so; timers fire in order, then `settle` runs after each. */
export class FakeClock implements Clock {
  private t = 0;
  private seq = 0;
  private timers: { at: number; id: number; fn: () => void; dead: boolean }[] = [];
  settle: () => void = () => {};

  now(): number {
    return this.t;
  }

  after(ms: number, fn: () => void): Cancel {
    const timer = { at: this.t + Math.max(0, ms), id: this.seq++, fn, dead: false };
    this.timers.push(timer);
    return () => {
      timer.dead = true;
    };
  }

  advance(ms: number): void {
    const end = this.t + ms;
    for (;;) {
      this.timers = this.timers.filter((x) => !x.dead);
      const next = this.timers.reduce<(typeof this.timers)[number] | null>(
        (a, b) => (b.at <= end && (!a || b.at < a.at || (b.at === a.at && b.id < a.id)) ? b : a),
        null,
      );
      if (!next) break;
      this.t = next.at;
      next.dead = true;
      next.fn();
      this.settle();
    }
    this.t = end;
  }
}

/** A bot on a real socket (Node's own WebSocket client): what mpServer.test.ts and mpDemo.ts drive. */
export function connect(url: string, bot: Bot): Promise<{ ws: WebSocket; closed: Promise<number> }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const closed = new Promise<number>((done) => ws.addEventListener('close', (e) => done(e.code)));
    bot.send = (msg) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    };
    ws.addEventListener('message', (e) => bot.receive(JSON.parse(String(e.data)) as ServerMsg));
    ws.addEventListener('open', () => resolve({ ws, closed }));
    ws.addEventListener('error', () => reject(new Error(`cannot open ${url}`)));
  });
}
