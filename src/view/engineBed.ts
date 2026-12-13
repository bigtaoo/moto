// S08 (3.3.100): the sound under a race -- the player's engine, the two nearest rivals' engines, the wind,
// and the tyres on a hard turn. Every one of them is a CC0 recording from public/audio (Playgama's rule
// 3.3.2 takes no sound made in code): what changes here is only how fast a file plays, how loud, through how
// open a filter, and which grain of a sprite goes next.
//
// None of it goes through audio.ts's voice budget (MAX_VOICES): the bed is always on, and counting it would
// leave the slaps and crashes fighting it for room. It plays into the effects bus, so the effects switch,
// the mute and every hold (pause, hidden page, ad, iOS interruption) silence it -- and while `bed()` says no,
// the loops are stopped and let go rather than left running at zero.

import type { World } from '../sim/world';
import { bed, duckMusic, sfx, type BedOut } from './audio';
import type { BedName } from './audioFiles';

/**
 * The loops are three identical, crossfaded cycles of `CYCLE` seconds each; playing only the middle one
 * (loopStart = T, loopEnd = 2T) skips the silence an mp3 encoder puts at both ends of a file.
 */
const CYCLE: Partial<Record<BedName, number>> = {
  eng_base: 0.45,
  eng_whine: 0.42,
  eng_fire: 1.2,
  eng_jet: 1.2,
  wind: 3,
};
/** Sprites: grains at every SLOT seconds, each one under GRAIN long. */
const SLOT = 0.15;
const GRAIN = 0.12;

interface Layer {
  n: BedName;
  /** Playback rate at a standstill and at the ride's top speed. */
  lo: number;
  hi: number;
  /** Gain at a standstill and at top speed. */
  v0: number;
  v1: number;
}
interface Ride {
  base: Layer;
  /** A second loop over the base: the mobility scooter's whine, the rocket's fire, the bathtub's jet. */
  extra?: Layer;
  /** A sprite scattered faster with speed: the cart's rattle, the chair's casters. */
  grain?: { n: BedName; slots: number; lo: number; hi: number; vol: number };
}
/** L.VEHICLES order. The numbers came out of the third audition round (doc 3.3.100). */
const RIDES: readonly Ride[] = [
  { base: { n: 'eng_base', lo: 0.75, hi: 1.7, v0: 0.55, v1: 1 } },
  {
    base: { n: 'eng_base', lo: 0.6, hi: 1.3, v0: 0.55, v1: 1 },
    grain: { n: 'rattle', slots: 5, lo: 4, hi: 16, vol: 0.5 },
  },
  {
    base: { n: 'eng_base', lo: 0.95, hi: 2, v0: 0.55, v1: 1 },
    grain: { n: 'casters', slots: 3, lo: 6, hi: 22, vol: 0.55 },
  },
  {
    base: { n: 'eng_base', lo: 0.55, hi: 1, v0: 0.55, v1: 1 },
    extra: { n: 'eng_whine', lo: 0.4, hi: 0.75, v0: 0, v1: 0.25 },
  },
  {
    base: { n: 'eng_base', lo: 0.7, hi: 1.4, v0: 0.4, v1: 0.6 },
    extra: { n: 'eng_fire', lo: 0.85, hi: 1.25, v0: 0.35, v1: 1 },
  },
  {
    base: { n: 'eng_base', lo: 0.7, hi: 1.4, v0: 0.4, v1: 0.6 },
    extra: { n: 'eng_jet', lo: 0.8, hi: 1.5, v0: 0.3, v1: 1 },
  },
];
/** The player's engine: the base loop and, on three of the rides, a second one. */
const layers = (r: Ride): Layer[] => (r.extra ? [r.base, r.extra] : [r.base]);
const rideOf = (i: number): Ride => RIDES[Math.max(0, Math.min(RIDES.length - 1, i))];
/** A rival is heard by its ride's loudest loop: the base for the first four, the fire or the jet after. */
const signature = (r: Ride): Layer => (r.extra && r.extra.n !== 'eng_whine' ? r.extra : r.base);

/** The whole bed against the other effects. */
const BED_VOL = 0.5;
/** Rivals: how many at once, and how far back or ahead one is still heard (metres along the road). */
export const RIVAL_SLOTS = 2;
const RIVAL_RANGE = 40;
const RIVAL_VOL = 0.45;
const WIND_VOL = 0.4;
/** The tyres: a turn this hard (|vx| over the ride's steer) at this speed (m/s); re-armed under REARM. */
const TYRE_TURN = 0.55;
const TYRE_REARM = 0.35;
const TYRE_SPEED = 11;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** One looping file with its own gain; started on creation, stopped and let go by `stop`. */
class Loop {
  private readonly src: AudioBufferSourceNode;
  private readonly gain: GainNode;
  constructor(
    private readonly o: BedOut,
    readonly n: BedName,
    buf: AudioBuffer,
    to: AudioNode,
  ) {
    const t = CYCLE[n] ?? 0;
    this.src = o.ctx.createBufferSource();
    this.src.buffer = buf;
    this.src.loop = true;
    if (t > 0 && buf.duration >= 2 * t) {
      this.src.loopStart = t;
      this.src.loopEnd = 2 * t;
    }
    this.gain = o.ctx.createGain();
    this.gain.gain.value = 0;
    this.src.connect(this.gain).connect(to);
    this.src.start(o.ctx.currentTime, t);
  }
  set(rate: number, vol: number): void {
    const now = this.o.ctx.currentTime;
    this.src.playbackRate.setTargetAtTime(rate, now, 0.06);
    this.gain.gain.setTargetAtTime(vol, now, 0.08);
  }
  /** `fade`: glide out first (a race ending); without, cut now (a hold, where time may not run on). */
  stop(fade: boolean): void {
    const { src, gain } = this;
    const now = this.o.ctx.currentTime;
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
    };
    if (fade) {
      gain.gain.setTargetAtTime(0, now, 0.06);
      src.stop(now + 0.3);
    } else src.stop();
  }
}

/** A rival heard in one of the RIVAL_SLOTS: who, and on what loop. */
interface Slot {
  id: number;
  loop: Loop;
}

/** What the bed needs to know of one rival each frame. */
export interface Heard {
  id: number;
  /** Metres from the player along the road; the sign doesn't matter. */
  dz: number;
  /** Speed over the rider's own top, 0..1. */
  s: number;
  ride: number;
}

export class EngineBed {
  /** The bed's own gain into the effects bus: the player's chain and the rivals all go through it. */
  private mix: GainNode | null = null;
  private tone: BiquadFilterNode | null = null;
  /** The player's engine layers (base, extra); a slot stays null until its file has been decoded. */
  private engine: (Loop | null)[] = [];
  private ride = -1;
  private wind: Loop | null = null;
  private slots: (Slot | null)[] = [];
  private grainT = 0;
  private armed = true;
  private ducked = -1;
  /** Live grain sources (tests count them); each takes itself off when it ends. */
  readonly grains = new Set<AudioBufferSourceNode>();
  private readonly heard: Heard[] = [];

  /** `where`: audio.ts's `bed`, or a stand-in in tests. */
  constructor(private readonly where: () => BedOut | null = bed) {}

  /** Live loops: the player's engine layers, the wind and the rivals. */
  get loops(): number {
    return this.engine.filter(Boolean).length + (this.wind ? 1 : 0) + this.slots.filter(Boolean).length;
  }

  /** A race frame, read off the world; `views` are the race view's riders, for each one's L.VEHICLES index. */
  race(dt: number, on: boolean, w: World, views: readonly { readonly vehicle: number }[]): void {
    const p = w.player;
    const heard = this.heard;
    heard.length = 0;
    if (on) {
      for (let i = 1; i < w.riders.length; i++) {
        const r = w.riders[i];
        if (r.state !== 'ride' || r.finished) continue;
        const dz = Math.abs(r.z - p.z);
        if (dz < RIVAL_RANGE) heard.push({ id: i, dz, s: clamp01(r.speed / r.top), ride: views[i].vehicle });
      }
    }
    const up = p.state === 'ride';
    const turn = up && p.steer > 0 ? Math.abs(p.vx) / p.steer : 0;
    this.frame(dt, on, up ? clamp01(p.speed / p.top) : 0, up ? p.speed : 0, turn, views[0].vehicle, heard);
  }

  /**
   * `s`: the player's speed over their top, 0..1; `mps` the same in m/s (for the tyres); `turn` how hard
   * they turn, |vx| over their steer; `ride` their L.VEHICLES index; `heard` the rivals near enough.
   */
  frame(dt: number, on: boolean, s: number, mps: number, turn: number, ride: number, heard: readonly Heard[]): void {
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
    if (ride !== this.ride) this.mount(ride);
    const r = rideOf(ride);
    // a race can start a moment after the tap that unlocks audio, before the files are decoded: each loop
    // starts on the first frame its file is there (3.3.100, found on the phone)
    layers(r).forEach((L, i) => {
      let l = this.engine[i];
      if (!l) {
        const b = o.buf(L.n);
        if (!b) return;
        l = this.engine[i] = new Loop(o, L.n, b, tone);
      }
      l.set(L.lo + (L.hi - L.lo) * s, BED_VOL * (L.v0 + (L.v1 - L.v0) * s));
    });
    tone.frequency.setTargetAtTime(900 + 5000 * s, o.ctx.currentTime, 0.1);
    if (!this.wind) {
      const w = o.buf('wind');
      if (w) this.wind = new Loop(o, 'wind', w, mix);
    }
    const g = clamp01((s - 0.25) / 0.75) ** 1.5;
    this.wind?.set(0.8 + 0.5 * s, BED_VOL * WIND_VOL * g);
    this.scatter(o, mix, dt, r, s);
    this.rivals(o, mix, heard);
    this.tyres(turn, mps);
    const d = Math.round(s * 10) / 10;
    if (d !== this.ducked) duckMusic((this.ducked = d));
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
    const cut = () => {
      mix.disconnect();
      tone?.disconnect();
    };
    if (fade) setTimeout(cut, 400);
    else cut();
    this.ducked = -1;
    duckMusic(0);
  }

  private open(o: BedOut): void {
    this.mix = o.ctx.createGain();
    this.mix.connect(o.bus);
    this.tone = o.ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.connect(this.mix);
    this.slots = Array.from({ length: RIVAL_SLOTS }, () => null);
  }

  /** A new ride: the old engine glides out, and `frame` starts the new one's layers. */
  private mount(ride: number): void {
    for (const l of this.engine) l?.stop(true);
    this.engine = layers(rideOf(ride)).map(() => null);
    this.ride = ride;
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

  /**
   * The RIVAL_SLOTS nearest rivals, each on its ride's signature loop, fading with distance. A rival keeps
   * its slot while it stays among the nearest, so its engine doesn't jump from one loop to another.
   */
  private rivals(o: BedOut, mix: GainNode, heard: readonly Heard[]): void {
    const near = [...heard].sort((a, b) => a.dz - b.dz).slice(0, RIVAL_SLOTS);
    const slots = this.slots;
    for (let k = 0; k < slots.length; k++) {
      const sl = slots[k];
      if (sl && !near.some((h) => h.id === sl.id)) {
        sl.loop.stop(true);
        slots[k] = null;
      }
    }
    for (const h of near) {
      let sl = slots.find((x) => x?.id === h.id) ?? null;
      const L = signature(rideOf(h.ride));
      if (sl && sl.loop.n !== L.n) {
        sl.loop.stop(true);
        slots[slots.indexOf(sl)] = sl = null;
      }
      if (!sl) {
        const k = slots.indexOf(null);
        const b = o.buf(L.n);
        if (k < 0 || !b) continue;
        sl = slots[k] = { id: h.id, loop: new Loop(o, L.n, b, mix) };
      }
      // a small detune per rider, so two on the same ride don't beat against the player's own loop
      const detune = 1 + 0.03 * ((h.id % 3) - 1);
      const fall = (1 - h.dz / RIVAL_RANGE) ** 2;
      sl.loop.set((L.lo + (L.hi - L.lo) * h.s) * detune, BED_VOL * RIVAL_VOL * fall * (L.v0 + (L.v1 - L.v0) * h.s));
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
