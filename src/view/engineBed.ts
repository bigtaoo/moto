// S08 (3.3.100): the sound under a race -- the player's engine, the two nearest rivals' engines, the wind,
// and the tyres on a hard turn. Every one of them is a CC0 recording from public/audio (Playgama's rule
// 3.3.2 takes no sound made in code): what changes here is only how fast a file plays, how loud, through how
// open a filter, from which side, and which grain of a sprite goes next.
//
// T08 (§3.3.124): each ride has its own engine, with gears and load (./engineRides); the rivals are placed
// left and right by where they are on screen (./ear) and rise a little in pitch coming up and fall going
// away; and a frame allocates nothing and sends an AudioParam only what changed (./engineLoop).
//
// None of it goes through the effects' voice budget (./voices, MAX_VOICES): the bed is always on, and
// counting it would leave the slaps and crashes fighting it for room. It plays into the bed's own bus under
// the effects, so the effects switch, the mute and every hold (pause, hidden page, ad, iOS interruption)
// silence it -- and while `bed()` says no, the loops are stopped and let go rather than left running at zero.

import type { Camera } from 'three';
import type { World } from '../sim/world';
import { bed, duckMusic, sfx, type BedOut } from './audio';
import { listen, panOf } from './ear';
import { Loop } from './engineLoop';
import { me, mine } from './me';
import { Drive, LAYERS, RIDES, rideAt, signature, type Ride } from './engineRides';

/** Sprites: grains at every SLOT seconds, each one under GRAIN long. */
const SLOT = 0.15;
const GRAIN = 0.12;

/** The whole bed against the other effects. */
const BED_VOL = 0.5;
/** Rivals: how many at once, and how far back or ahead one is still heard (metres along the road). */
export const RIVAL_SLOTS = 2;
const RIVAL_RANGE = 40;
const RIVAL_VOL = 0.45;
/** A rival closing at CLOSE m/s plays DOPPLER higher; going away as fast, as much lower. */
const DOPPLER = 0.03;
const CLOSE = 12;
const WIND_VOL = 0.4;
/** The tyres: a turn this hard (|vx| over the ride's steer) at this speed (m/s); re-armed under REARM. */
const TYRE_TURN = 0.55;
const TYRE_REARM = 0.35;
const TYRE_SPEED = 11;
/** The filter over the player's engine only moves when it would move this much (Hz). */
const TONE_EPS = 40;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** A rival heard in one of the RIVAL_SLOTS: who, on what loop, and its engine's gears. */
interface Slot {
  id: number;
  loop: Loop;
  drive: Drive;
}

/** What the bed needs to know of one rival each frame. */
export interface Heard {
  id: number;
  /** Metres from the player along the road; the sign doesn't matter. */
  dz: number;
  /** Speed over the rider's own top, 0..1. */
  s: number;
  ride: number;
  /** -1 (left) .. 1 (right), from where it is on screen (./ear). */
  pan: number;
  /** Metres a second it is closing on the player (negative: going away). */
  close: number;
}

/** The view of one rider the bed reads: which ride, and where it is drawn (for its place left to right). */
interface RiderLook {
  readonly vehicle: number;
  readonly root?: import('three').Object3D;
}

export class EngineBed {
  /** The bed's own gain into its bus: the player's chain and the rivals all go through it. */
  private mix: GainNode | null = null;
  private tone: BiquadFilterNode | null = null;
  private toneHz = -1;
  /** The player's engine layers (base, extra); a slot stays null until its file has been decoded. */
  private engine: (Loop | null)[] = [];
  private readonly drive = new Drive();
  private ride = -1;
  private wind: Loop | null = null;
  private slots: (Slot | null)[] = [];
  private grainT = 0;
  private armed = true;
  private ducked = -1;
  /** Live grain sources (tests count them); each takes itself off when it ends. */
  readonly grains = new Set<AudioBufferSourceNode>();
  /** The rivals heard this frame: a pool reused frame to frame, `count` of them in use. */
  private readonly heard: Heard[] = [];
  /** The two nearest of `heard`, by index (a frame's sort used to copy and slice the whole list). */
  private readonly near: number[] = [];

  /** `where`: audio.ts's `bed`, or a stand-in in tests. */
  constructor(private readonly where: () => BedOut | null = bed) {}

  /** Live loops: the player's engine layers, the wind and the rivals. */
  get loops(): number {
    return this.engine.filter(Boolean).length + (this.wind ? 1 : 0) + this.slots.filter(Boolean).length;
  }

  /**
   * A race frame, read off the world; `views` are the race view's riders, for each one's L.VEHICLES index
   * and where it is drawn; `cam` the race camera, which sounds are placed against (./ear).
   */
  race(dt: number, on: boolean, w: World, views: readonly RiderLook[], cam: Camera | null = null): void {
    listen(on ? cam : null);
    const p = mine(w);
    const heard = this.heard;
    let n = 0;
    if (on) {
      for (let i = 0; i < w.riders.length; i++) {
        const r = w.riders[i];
        if (i === me() || r.state !== 'ride' || r.finished) continue;
        const dz = Math.abs(r.z - p.z);
        if (dz >= RIVAL_RANGE) continue;
        const h = heard[n] ?? (heard[n] = { id: 0, dz: 0, s: 0, ride: 0, pan: 0, close: 0 });
        h.id = i;
        h.dz = dz;
        h.s = clamp01(r.speed / r.top);
        h.ride = views[i].vehicle;
        h.pan = panOf(views[i].root);
        // behind and faster, or ahead and slower: coming closer
        h.close = (r.z < p.z ? 1 : -1) * (r.speed - p.speed);
        n++;
      }
    }
    const up = p.state === 'ride';
    const turn = up && p.steer > 0 ? Math.abs(p.vx) / p.steer : 0;
    this.frame(dt, on, up ? clamp01(p.speed / p.top) : 0, up ? p.speed : 0, turn, views[me()].vehicle, heard, n);
  }

  /**
   * `s`: the player's speed over their top, 0..1; `mps` the same in m/s (for the tyres); `turn` how hard
   * they turn, |vx| over their steer; `ride` their L.VEHICLES index; `heard` the rivals near enough, the
   * first `count` of them.
   */
  frame(
    dt: number,
    on: boolean,
    s: number,
    mps: number,
    turn: number,
    ride: number,
    heard: readonly Heard[],
    count = heard.length,
  ): void {
    // off (the race over, a replay, a wait): glide out if sound still runs; silenced (a hold, the mute, the
    // effects switch): cut, since a suspended context's clock won't reach a scheduled stop
    if (!on) {
      if (this.mix) this.stop(this.where() !== null);
      return;
    }
    const o = this.where();
    if (!o) return this.stop(false);
    if (!this.mix) this.open(o);
    const { mix, tone } = this;
    if (!mix || !tone) return;
    const ri = rideAt(ride);
    if (ri !== this.ride) this.mount(ri);
    const r = RIDES[ri];
    const d = this.drive;
    d.step(dt, s, r.gears);
    // a race can start a moment after the tap that unlocks audio, before the files are decoded: each loop
    // starts on the first frame its file is there (3.3.100, found on the phone)
    const ls = LAYERS[ri];
    for (let i = 0; i < ls.length; i++) {
      const L = ls[i];
      let l = this.engine[i];
      if (!l) {
        const b = o.buf(L.n);
        if (!b) continue;
        l = this.engine[i] = new Loop(o, L.n, b, tone);
      }
      l.set(d.rate(L), BED_VOL * d.vol(L, s), d.shifted);
    }
    // pulling, the engine opens up; coasting, it closes
    const hz = (900 + 5000 * s) * (0.7 + 0.6 * d.load);
    if (Math.abs(hz - this.toneHz) > TONE_EPS) {
      tone.frequency.setTargetAtTime(hz, o.ctx.currentTime, 0.1);
      this.toneHz = hz;
    }
    if (!this.wind) {
      const w = o.buf('wind');
      if (w) this.wind = new Loop(o, 'wind', w, mix);
    }
    const g = clamp01((s - 0.25) / 0.75) ** 1.5;
    this.wind?.set(0.8 + 0.5 * s, BED_VOL * WIND_VOL * g);
    this.scatter(o, mix, dt, r, s);
    this.rivals(o, mix, dt, heard, count);
    this.tyres(turn, mps);
    const dk = Math.round(s * 10) / 10;
    if (dk !== this.ducked) duckMusic((this.ducked = dk));
  }

  /** Stop everything and let it go; `fade` glides it out first. Safe to call when nothing is playing. */
  stop(fade = false): void {
    if (!this.mix) return;
    for (const l of this.engine) l?.stop(fade);
    this.wind?.stop(fade);
    for (const sl of this.slots) sl?.loop.stop(fade);
    for (const g of this.grains) g.stop();
    this.engine = [];
    this.wind = null;
    this.slots = [];
    this.grains.clear();
    this.ride = -1;
    const { mix, tone } = this;
    this.mix = this.tone = null;
    this.toneHz = -1;
    const cut = () => {
      mix.disconnect();
      tone?.disconnect();
    };
    if (fade) setTimeout(cut, 400);
    else cut();
    this.ducked = -1;
    duckMusic(0);
    listen(null);
  }

  private open(o: BedOut): void {
    this.mix = o.ctx.createGain();
    this.mix.connect(o.bus);
    this.tone = o.ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.connect(this.mix);
    this.slots = Array.from({ length: RIVAL_SLOTS }, () => null);
  }

  /** A new ride: the old engine glides out, and `frame` starts the new one's layers in first gear. */
  private mount(ride: number): void {
    for (const l of this.engine) l?.stop(true);
    this.engine = LAYERS[ride].map(() => null);
    this.ride = ride;
    this.drive.reset();
  }

  /** The cart's rattle and the chair's casters: random grains, more of them the faster it goes. */
  private scatter(o: BedOut, mix: GainNode, dt: number, r: Ride, s: number): void {
    const gr = r.grain;
    const b = gr && s > 0.05 ? o.buf(gr.n) : undefined;
    if (!gr || !b) return;
    this.grainT += dt * (gr.lo + (gr.hi - gr.lo) * s);
    for (; this.grainT >= 1; this.grainT--) {
      const src = o.ctx.createBufferSource();
      src.buffer = b;
      src.playbackRate.value = 0.9 + Math.random() * 0.25;
      const g = o.ctx.createGain();
      g.gain.value = BED_VOL * gr.vol * (0.6 + 0.4 * Math.random()) * (0.5 + 0.5 * s);
      src.connect(g).connect(mix);
      src.onended = () => {
        this.grains.delete(src);
        src.disconnect();
        g.disconnect();
      };
      this.grains.add(src);
      src.start(o.ctx.currentTime, Math.floor(Math.random() * gr.slots) * SLOT, GRAIN);
    }
  }

  /** Indices into `heard` of the RIVAL_SLOTS nearest of its first `count`, into `this.near`. */
  private nearest(heard: readonly Heard[], count: number): number[] {
    const near = this.near;
    let len = 0;
    for (let i = 0; i < count; i++) {
      let k = len;
      while (k > 0 && heard[near[k - 1]].dz > heard[i].dz) k--;
      if (k >= RIVAL_SLOTS) continue;
      for (let j = Math.min(len, RIVAL_SLOTS - 1); j > k; j--) near[j] = near[j - 1];
      near[k] = i;
      len = Math.min(len + 1, RIVAL_SLOTS);
    }
    near.length = len;
    return near;
  }

  /**
   * The RIVAL_SLOTS nearest rivals, each on its ride's signature loop, fading with distance, placed left or
   * right. A rival keeps its slot while it stays among the nearest, so its engine doesn't jump from one loop
   * to another.
   */
  private rivals(o: BedOut, mix: GainNode, dt: number, heard: readonly Heard[], count: number): void {
    const near = this.nearest(heard, count);
    const slots = this.slots;
    for (let k = 0; k < slots.length; k++) {
      const sl = slots[k];
      if (!sl) continue;
      let kept = false;
      for (let j = 0; j < near.length; j++) if (heard[near[j]].id === sl.id) kept = true;
      if (!kept) {
        sl.loop.stop(true);
        slots[k] = null;
      }
    }
    for (let q = 0; q < near.length; q++) {
      const h = heard[near[q]];
      const L = signature(RIDES[rideAt(h.ride)]);
      let k = -1;
      for (let j = 0; j < slots.length; j++) if (slots[j]?.id === h.id) k = j;
      let sl = k >= 0 ? slots[k] : null;
      if (sl && sl.loop.n !== L.n) {
        sl.loop.stop(true);
        slots[k] = sl = null;
      }
      if (!sl) {
        k = slots.indexOf(null);
        const b = o.buf(L.n);
        if (k < 0 || !b) continue;
        sl = slots[k] = { id: h.id, loop: new Loop(o, L.n, b, mix, true), drive: new Drive() };
      }
      sl.drive.step(dt, h.s, RIDES[rideAt(h.ride)].gears);
      // a small detune per rider, so two on the same ride don't beat against the player's own loop; and a
      // touch of Doppler, so a rival coming past is heard going by
      const detune = 1 + 0.03 * ((h.id % 3) - 1);
      const doppler = 1 + DOPPLER * Math.max(-1, Math.min(1, h.close / CLOSE));
      const fall = (1 - h.dz / RIVAL_RANGE) ** 2;
      sl.loop.set(sl.drive.rate(L) * detune * doppler, BED_VOL * RIVAL_VOL * fall * sl.drive.vol(L, h.s));
      sl.loop.place(h.pan);
    }
  }

  /** A turn past TYRE_TURN at speed squeals once, and again only after easing off under TYRE_REARM. */
  private tyres(turn: number, mps: number): void {
    if (turn < TYRE_REARM) this.armed = true;
    else if (this.armed && turn >= TYRE_TURN && mps >= TYRE_SPEED) {
      this.armed = false;
      sfx.tyre(0.45);
    }
  }
}
