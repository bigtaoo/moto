// One looping file of the engine bed (./engineBed) with its own gain and, for a rival, its own place left
// to right. S08 (3.3.100) wrote it inside engineBed.ts; T08 (§3.3.124) moved it here and made it touch its
// AudioParams only when a value really changed: the bed sets every loop every frame, and a race at a steady
// speed used to schedule ~300 `setTargetAtTime` events a second that changed nothing.

import type { BedOut } from './audio';
import type { BedName } from './audioFiles';

/**
 * The loops are three identical, crossfaded cycles of `CYCLE` seconds each; playing only the middle one
 * (loopStart = T, loopEnd = 2T) skips the silence an mp3 encoder puts at both ends of a file. A file not
 * listed here loops whole.
 */
export const CYCLE: Partial<Record<BedName, number>> = {
  eng_scooter: 0.5,
  eng_cart: 0.9,
  eng_chair: 1,
  eng_mobility: 1,
  eng_rocket: 0.35,
  eng_tub: 1,
  eng_fire: 1.2,
  eng_jet: 1.2,
  wind: 3,
};

/** Changes smaller than these are not sent: a rate within 0.4 % (7 cents), a gain within 0.004, a pan within 0.02. */
const RATE_EPS = 0.004;
const VOL_EPS = 0.004;
const PAN_EPS = 0.02;

/** One looping file, started on creation, stopped and let go by `stop`. */
export class Loop {
  private readonly src: AudioBufferSourceNode;
  private readonly gain: GainNode;
  /** Only a rival's loop has one; null too where the browser has no StereoPannerNode. */
  private readonly panner: StereoPannerNode | null;
  private rate = -1;
  private vol = -1;
  private pan = 0;
  constructor(
    private readonly o: BedOut,
    readonly n: BedName,
    buf: AudioBuffer,
    to: AudioNode,
    panned = false,
  ) {
    const t = CYCLE[n] ?? 0;
    const ctx = o.ctx;
    this.src = ctx.createBufferSource();
    this.src.buffer = buf;
    this.src.loop = true;
    if (t > 0 && buf.duration >= 2 * t) {
      this.src.loopStart = t;
      this.src.loopEnd = 2 * t;
    }
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.panner = panned && typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    const head = this.src.connect(this.gain);
    (this.panner ? head.connect(this.panner) : head).connect(to);
    this.src.start(ctx.currentTime, t);
  }

  /** Glide to `rate` and `vol`; `fast`: a gear change, which drops quicker than a change of speed. */
  set(rate: number, vol: number, fast = false): void {
    const now = this.o.ctx.currentTime;
    if (Math.abs(rate - this.rate) > RATE_EPS * rate) {
      this.src.playbackRate.setTargetAtTime(rate, now, fast ? 0.035 : 0.06);
      this.rate = rate;
    }
    if (Math.abs(vol - this.vol) > VOL_EPS) {
      this.gain.gain.setTargetAtTime(vol, now, 0.08);
      this.vol = vol;
    }
  }

  /** -1 (left) .. 1 (right). */
  place(pan: number): void {
    if (!this.panner || Math.abs(pan - this.pan) <= PAN_EPS) return;
    this.panner.pan.setTargetAtTime(pan, this.o.ctx.currentTime, 0.05);
    this.pan = pan;
  }

  /** `fade`: glide out first (a race ending); without, cut now (a hold, where time may not run on). */
  stop(fade: boolean): void {
    const { src, gain, panner } = this;
    const now = this.o.ctx.currentTime;
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
      panner?.disconnect();
    };
    if (fade) {
      gain.gain.setTargetAtTime(0, now, 0.06);
      src.stop(now + 0.3);
    } else src.stop();
  }
}
