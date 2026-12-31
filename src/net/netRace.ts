// T16 (§3.3.141): a multiplayer race's frame. Two worlds read the relay's confirmed log (inputSource.ts):
// `live`, the race itself, steps onto every tick the moment it is confirmed and is the one hashed for the
// relay; `world`, the picture, is walked through the same ticks at an even 30 a second by the Pacer
// (playback.ts), a few ticks behind the newest, so the relay's 10 pulses a second never show as steps.
// The local hands go out at most once a local tick, only when they change or carry a tap, and the local
// bike's sideways move is drawn ahead of the picture (predict.ts). Nothing but confirmed input ever
// steps a world: two machines given the same log are the same race, tick for tick.

import type { FrameBatch, NetInput, RaceStart } from '../../server/mpProtocol';
import * as C from '../sim/config';
import { hashState } from '../sim/hash';
import { quantize, toNet, NET } from '../sim/netInput';
import { seatRider } from '../sim/seats';
import type { Input, Rider } from '../sim/types';
import type { RaceRun } from '../app/race';
import { MOTION } from '../view/motion';
import { sfx } from '../view/audio';
import { me } from '../view/me';
import { NetInputSource, type Cursor } from './inputSource';
import { Pacer } from './playback';
import { Latency, predictX } from './predict';

/** At most this many live ticks a frame: a long resync is caught up over a few frames, not in one stall. */
const PUMP_MAX = 300;
/** Hashes kept for a problem report. */
const KEEP_HASHES = 40;

export interface Wire {
  /** An input for the relay: `{type:'in'}`. */
  input(tx: number, steer: number, bits: number): void;
  hash(tick: number, h: string): void;
  done(tick: number, h: string): void;
  /** The screen the flow is on: hands count only in a race. */
  racing(): boolean;
}

export class NetRace {
  readonly src: NetInputSource;
  readonly lat = new Latency();
  private readonly liveC: Cursor;
  private readonly picC: Cursor;
  private readonly pacer: Pacer;
  private readonly hands: Input;
  /** The local 30 Hz clock the hands are read on. */
  private acc = 0;
  private sentKey = '';
  /** The live race swung the local rider's slap since the last local tick. */
  private swungLive = false;
  private wasAttack = false;
  /** The live hashes sent, newest last: what a problem report carries. */
  readonly hashes: { tick: number; h: string }[] = [];
  /** The live tick the race ended on (it sent `done`), or -1. */
  liveOver = -1;
  /** §3.3.277: each human seat's place at that tick, or null before it (see `placeOf`). */
  private places: Map<number, number> | null = null;
  private readonly myId: number;

  constructor(
    private readonly race: RaceRun,
    readonly start: RaceStart,
    private readonly wire: Wire,
  ) {
    this.src = new NetInputSource(start.humans.length);
    this.liveC = this.src.cursor();
    this.picC = this.src.cursor();
    this.picC.seen = (n) => {
      if (n.seat === start.seat) this.lat.seen(key(n), performance.now());
    };
    this.pacer = new Pacer(start.fpb);
    this.myId = seatRider(race.world, start.seat).id;
    this.hands = { ...race.live.seat(start.seat).input };
    race.view.predict = (x) => {
      const p = predictX(race.world, start.seat, this.hands, this.lat.ticks);
      return p === null ? x : p;
    };
  }

  /** A pulse, or a resync's log, from the relay. */
  add(b: FrameBatch, now = performance.now()): void {
    this.src.add(b);
    this.pacer.arrive(this.src.to, now);
    this.pump();
  }

  /** The newest tick the race has: what a resume asks to be sent everything after. */
  get last(): number {
    return this.src.to;
  }

  /**
   * Where the human in `seat` came. §3.3.277: read the moment the race ended, not when the results open: the
   * race steps on for the 2.5 s between, and one placed by distance who rolls over the line in them is counted
   * in again behind everybody (9th of eight, which pays nothing). Before the end, where they are now.
   */
  placeOf(seat: number): number {
    const live = this.race.live;
    return this.places?.get(seat) ?? live.placeOf(seatRider(live, seat));
  }

  /** Step the race itself through every tick confirmed so far (up to PUMP_MAX of them). */
  pump(): void {
    const live = this.race.live;
    const rec = this.race.recorder;
    const every = this.start.hashEvery;
    for (let n = 0; n < PUMP_MAX && this.src.feed(live, this.liveC); n++) {
      rec.capture(live);
      live.step();
      for (const e of live.events.splice(0)) {
        if (e.type === 'swing' && e.rider === this.myId) this.swungLive = true;
        if (e.type === 'over' && this.liveOver < 0) {
          this.liveOver = live.tick;
          this.places = new Map(this.start.humans.map((k) => [k, live.placeOf(seatRider(live, k))]));
          this.wire.done(live.tick, hashState(live));
        }
      }
      if (every > 0 && live.tick % every === 0) {
        const h = hashState(live);
        this.hashes.push({ tick: live.tick, h });
        if (this.hashes.length > KEEP_HASHES) this.hashes.shift();
        this.wire.hash(live.tick, h);
      }
    }
  }

  frame(now: number, dt: number): void {
    const race = this.race;
    this.pump();
    // the hands, read and sent on a local 30 Hz clock
    this.acc = Math.min(this.acc + dt, 4 * C.DT);
    while (this.acc >= C.DT) {
      this.acc -= C.DT;
      this.handsTick(now);
    }
    // the picture: an even 30 ticks a second, a beat behind the newest, frozen by a hitstop, slowed by a
    // slow-motion beat (its own clock: the race runs on regardless)
    const shownDt = race.loop.scale(dt, race.feel, MOTION.calm, 0);
    const pos = this.pacer.advance(shownDt, now, this.src.to);
    const w = race.world;
    let n = 0;
    while (w.tick < Math.floor(pos) && n++ < PUMP_MAX && this.src.feed(w, this.picC)) race.play();
    const alpha = w.tick === Math.floor(pos) ? pos - w.tick : 1;
    this.src.prune(Math.min(race.live.tick, w.tick));
    race.view.update(shownDt, alpha);
  }

  /** One local tick: the hands read, quantized as the wire carries them, and sent if they say anything new. */
  private handsTick(now: number, racing = this.wire.racing()): void {
    const race = this.race;
    const h = this.hands;
    race.hands(h, racing);
    race.swung(this.swungLive);
    this.swungLive = false;
    if (!racing) h.taunt = false;
    quantize(h);
    const n = toNet(this.start.seat, 0, h);
    const k = key(n);
    const tap = (n.bits & NET.taps) !== 0;
    if (h.attack && !this.wasAttack) this.slapAhead(now);
    this.wasAttack = h.attack;
    if (k === this.sentKey && !tap) return;
    this.sentKey = k;
    this.wire.input(n.tx, n.steer, n.bits);
    this.lat.out(k, now);
  }

  /** The slap is drawn and heard the moment it is pressed; whether it lands waits for the race. */
  private slapAhead(now: number): void {
    const race = this.race;
    const w = race.world;
    const p = w.riders[me()];
    if (p.state !== 'ride' || p.airT > 0 || p.atkT > 0 || p.blindT > 0 || useless(p.weapon)) return;
    const t = w.targetFor(p, 0.3);
    const side = t ? (t.x >= p.x ? 1 : -1) : p.atkSide === 1 ? -1 : 1;
    race.view.riders[me()].swing(side, C.ATTACK.windup * C.DT);
    sfx.whoosh();
    race.ownSwing = now;
  }

  /**
   * Let go of everything at once: the tab is going into the background, where no frame runs to send the
   * hands, and the relay would hold the last ones (a steer held into another tab would ride on).
   */
  release(): void {
    this.handsTick(performance.now(), false);
  }

  dispose(): void {
    if (this.race.view) this.race.view.predict = null;
  }
}

/** A weapon that is poured or thrown rather than swung (src/sim/combat.ts tryAttack). */
const useless = (wp: Rider['weapon']): boolean => {
  const use = wp && C.WEAPON[wp].use;
  return use === 'pour' || use === 'throw';
};

const key = (n: NetInput): string => `${n.tx},${n.steer},${n.bits}`;
