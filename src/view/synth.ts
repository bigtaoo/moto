// The round-4 effects (a cow's moo, a hydrant's hiss, oil glugging out and a rider slipping on it, a
// tumbleweed's rustle, the taunt's boing, the boss's fanfare, bowling pins, a crate cracking, a barrel's
// clang), and §3.3.163's interface sounds (./uiSounds), made from code into sample buffers once audio
// unlocks: no files to fetch, nothing on the bundle but this. Each is a function of the sample rate returning mono samples in -1..1.

const TAU = Math.PI * 2;
type Gen = (sr: number) => Float32Array;

/** `secs` of samples, each from `f(t, i)`, faded out over the last 15 ms so none ends on a click. */
function make(sr: number, secs: number, f: (t: number, i: number) => number): Float32Array {
  const out = new Float32Array(Math.ceil(sr * secs));
  const fade = Math.ceil(sr * 0.015);
  for (let i = 0; i < out.length; i++) out[i] = f(i / sr, i) * Math.min(1, (out.length - 1 - i) / fade);
  return out;
}

/** Rise over `a` seconds, then fall away with time constant `d`. */
const env = (t: number, a: number, d: number) => (t < a ? t / a : Math.exp(-(t - a) / d));
const noise = () => Math.random() * 2 - 1;

/** A one-pole low-pass, `k` 0..1 per sample (higher: brighter). */
function lowpass() {
  let y = 0;
  return (x: number, k: number) => (y += k * (x - y));
}

/** Scale to a peak of `peak`. */
function norm(s: Float32Array, peak = 0.9): Float32Array {
  let m = 0;
  for (const v of s) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < s.length; i++) s[i] *= peak / m;
  return s;
}

/** Decaying sine partials [freq, gain, decay], struck at `at` seconds. */
function strike(t: number, at: number, parts: readonly (readonly [number, number, number])[]): number {
  const u = t - at;
  if (u < 0) return 0;
  let v = 0;
  for (const [f, g, d] of parts) v += Math.sin(TAU * f * u) * g * Math.exp(-u / d);
  return v * Math.min(1, u * 2000);
}

/** §3.3.163: a small hard tick at `at` s -- two partials and a grain of noise (back, the switches). */
function tick(t: number, at: number, f: number): number {
  return (
    strike(t, at, [
      [f, 0.4, 0.008],
      [f * 1.55, 0.25, 0.005],
    ]) + (t >= at && t - at < 0.002 ? noise() * 0.5 : 0)
  );
}

export const SYNTHS = {
  /** G18a: wheels into standing water: a slap, then a bright hiss of drops thinning out. */
  splash: (sr) => {
    const lo = lowpass();
    const hi = lowpass();
    return norm(
      make(sr, 0.5, (t) => {
        const n = noise();
        return lo(n, 0.12) * env(t, 0.004, 0.05) * 2.2 + (n - hi(n, 0.3)) * env(t, 0.03, 0.16) * 0.7;
      }),
      0.7,
    );
  },
  /** G18a: a forklift's horn, twice: two reedy notes a little apart. */
  toot: (sr) =>
    norm(
      make(sr, 0.42, (t) => {
        const u = t < 0.21 ? t : t - 0.21;
        const on = u < 0.14 ? Math.min(1, u * 120, (0.14 - u) * 120) : 0;
        const reed = (f: number) => Math.tanh(2.5 * Math.sin(TAU * f * t));
        return (reed(415) + 0.8 * reed(523)) * on;
      }),
      0.5,
    ),
  /** A low sawtooth that sags in pitch, through a filter that opens and closes: mmmOOOoo. */
  moo: (sr) => {
    const lp = lowpass();
    let ph = 0;
    return norm(
      make(sr, 1.1, (t) => {
        const f = 150 - 40 * t + 3 * Math.sin(TAU * 5 * t);
        ph = (ph + f / sr) % 1;
        const open = 0.02 + 0.06 * Math.sin(Math.PI * Math.min(1, t / 1.0));
        const a = t < 0.12 ? t / 0.12 : t > 0.85 ? Math.max(0, (1.1 - t) / 0.25) : 1;
        return lp(ph * 2 - 1, open) * a;
      }),
    );
  },
  /** Hiss that bursts and settles, with a splashy flutter. */
  spray: (sr) => {
    const lp = lowpass();
    return norm(
      make(sr, 0.9, (t) => {
        const n = noise();
        const hi = n - lp(n, 0.25);
        return hi * env(t, 0.04, 0.35) * (0.8 + 0.2 * Math.sin(TAU * 23 * t));
      }),
      0.7,
    );
  },
  /** Three bubbles rising out of a can. */
  glug: (sr) =>
    norm(
      make(sr, 0.5, (t) => {
        let v = 0;
        for (let k = 0; k < 3; k++) {
          const u = t - k * 0.13;
          if (u < 0 || u > 0.12) continue;
          const f = 180 + k * 40 + 900 * u;
          v += Math.sin(TAU * f * u) * Math.sin((Math.PI * u) / 0.12);
        }
        return v;
      }),
    ),
  /** A slide whistle falling away: a foot gone on the oil. */
  slip: (sr) => {
    let ph = 0;
    return norm(
      make(sr, 0.55, (t) => {
        const f = 1400 * Math.exp(-t * 3.2) + 250 + 18 * Math.sin(TAU * 7 * t);
        ph += f / sr;
        return Math.sin(TAU * ph) * env(t, 0.02, 0.3);
      }),
      0.6,
    );
  },
  /** Dry twigs crackling: sparse clicks in a soft brush of noise. */
  rustle: (sr) => {
    const lp = lowpass();
    return norm(
      make(sr, 0.45, (t) => {
        const n = noise();
        const click = Math.random() < 0.006 ? noise() * 1.2 : 0;
        return (lp(n, 0.4) + click) * env(t, 0.03, 0.15);
      }),
      0.7,
    );
  },
  /** A spring boing that wobbles up: the taunt. */
  boing: (sr) => {
    let ph = 0;
    return norm(
      make(sr, 0.6, (t) => {
        const f = 260 + 260 * t + 90 * Math.sin(TAU * 14 * t) * Math.exp(-t * 4);
        ph += f / sr;
        return Math.sin(TAU * ph) * env(t, 0.005, 0.25);
      }),
      0.7,
    );
  },
  /** Four square-wave notes up the chord, the last held: the boss is down. */
  fanfare: (sr) => {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    return norm(
      make(sr, 0.85, (t) => {
        const k = Math.min(3, Math.floor(t / 0.09));
        const u = t - k * 0.09;
        const sq = Math.sin(TAU * notes[k] * u) > 0 ? 1 : -1;
        const a = k < 3 ? (u < 0.07 ? 1 : 0.2) : Math.exp(-u / 0.3);
        return sq * a * Math.min(1, u * 400) * 0.5;
      }),
      0.5,
    );
  },
  /** Five wooden pins knocking into each other. */
  pins: (sr) => {
    const hits = [0, 0.035, 0.07, 0.12, 0.19].map((at, k) => [at, 1 - k * 0.12, 1 + k * 0.07] as const);
    return norm(
      make(sr, 0.5, (t) => {
        let v = 0;
        for (const [at, g, s] of hits) {
          v +=
            strike(t, at, [
              [780 * s, 0.6, 0.05],
              [1270 * s, 0.4, 0.035],
              [2050 * s, 0.25, 0.02],
            ]) * g;
          if (t >= at && t - at < 0.01) v += noise() * 0.5 * g;
        }
        return v;
      }),
    );
  },
  /** Planks snapping: a hard noise crack over a hollow knock. */
  crack: (sr) => {
    const lp = lowpass();
    return norm(
      make(sr, 0.35, (t) => {
        const n = noise();
        return (
          (n - lp(n, 0.1)) * env(t, 0.001, 0.03) +
          strike(t, 0, [
            [190, 0.7, 0.07],
            [430, 0.3, 0.04],
          ])
        );
      }),
    );
  },
  /** A steel drum's inharmonic ring. */
  clang: (sr) =>
    norm(
      make(
        sr,
        0.9,
        (t) =>
          strike(t, 0, [
            [310, 0.6, 0.35],
            [833, 0.45, 0.22],
            [1297, 0.35, 0.15],
            [1980, 0.25, 0.09],
          ]) + (t < 0.006 ? noise() * 0.6 : 0),
      ),
    ),
  // §3.3.163: the interface's own sounds, played by ./uiSounds when a sign lands or a button is pressed.
  /**
   * A hollow sheet-metal sign landing flat -- a thud and a short clank -- and its one small bounce 0.12 s on,
   * which is where style.signs.css's drop bounces (45% and 82% of 320 ms). The results board.
   */
  slam: (sr) => {
    const lp = lowpass();
    return norm(
      make(sr, 0.55, (t) => {
        let v = lp(noise(), 0.3) * env(t, 0.001, 0.012) * 0.8;
        for (const [at, g, s] of [
          [0, 1, 1],
          [0.118, 0.3, 1.3],
        ])
          v +=
            g *
            strike(t, at, [
              [95 * s, 1, 0.09],
              [210 * s, 0.5, 0.06],
              [523 * s, 0.35, 0.12],
              [1187 * s, 0.25, 0.08],
            ]);
        return v;
      }),
    );
  },
  /** First place's post driven into the ground: a falling boom, a ringing post and a crunch of dirt. */
  smash: (sr) => {
    const lp = lowpass();
    let ph = 0;
    return norm(
      make(sr, 0.8, (t) => {
        ph += (60 + 80 * Math.exp(-t * 25)) / sr;
        return (
          Math.sin(TAU * ph) * env(t, 0.002, 0.18) +
          lp(noise(), 0.15) * env(t, 0.002, 0.06) * 0.9 +
          strike(t, 0.004, [
            [347, 0.45, 0.25],
            [911, 0.35, 0.18],
            [1460, 0.25, 0.12],
          ])
        );
      }),
    );
  },
  /** The chequered flag snapping out: two quick cracks of cloth. */
  flap: (sr) => {
    const lp = lowpass();
    return norm(
      make(sr, 0.22, (t) => {
        const n = noise();
        return (n - lp(n, 0.2)) * (env(t, 0.004, 0.02) + 0.6 * env(Math.max(0, t - 0.07), 0.004, 0.03));
      }),
      0.6,
    );
  },
  /** A rusty hinge: stick-slip squeaks that speed up as the hanging sign swings through the middle. */
  creak: (sr) => {
    const w = (TAU * 820) / sr;
    const c = 2 * 0.996 * Math.cos(w);
    let y1 = 0;
    let y2 = 0;
    let ph = 0;
    return norm(
      make(sr, 1.05, (t) => {
        const rate = 35 + 70 * Math.abs(Math.sin((Math.PI * t) / 0.33));
        ph += rate / sr;
        const x = ph >= 1 ? 1 : 0;
        ph %= 1;
        const y = c * y1 - 0.992 * y2 + x;
        y2 = y1;
        y1 = y;
        return y * Math.min(1, t * 20) * Math.exp(-t * 1.6);
      }),
      0.6,
    );
  },
  /** A page sliding in: a short swish of air. */
  slide: (sr) => {
    const lp = lowpass();
    const hp = lowpass();
    return norm(
      make(sr, 0.2, (t) => {
        const n = lp(noise(), 0.05 + 1.5 * t);
        return (n - hp(n, 0.02)) * env(t, 0.07, 0.04);
      }),
      0.5,
    );
  },
  /** The rebirth's seal: a rubber stamp thumped down on paper. */
  stamp: (sr) => {
    const lp = lowpass();
    return norm(
      make(sr, 0.3, (t) => lp(noise(), 0.06) * env(t, 0.002, 0.04) * 2 + Math.sin(TAU * 120 * t) * env(t, 0.002, 0.05)),
    );
  },
  /** The green main button: a chunky knock on a sign. */
  press: (sr) =>
    norm(
      make(
        sr,
        0.2,
        (t) =>
          strike(t, 0, [
            [180, 0.8, 0.05],
            [440, 0.4, 0.03],
            [960, 0.2, 0.015],
          ]) + (t < 0.003 ? noise() * 0.4 : 0),
      ),
    ),
  /** Back: two ticks going down. */
  back: (sr) => norm(make(sr, 0.15, (t) => tick(t, 0, 1300) + tick(t, 0.055, 900))),
  /** A switch flipped: click and clack (played higher for on, lower for off). */
  toggle: (sr) => norm(make(sr, 0.1, (t) => tick(t, 0, 2200) + 0.7 * tick(t, 0.035, 1500))),
  /** A tab picked: a light flick. */
  tab: (sr) => {
    const lp = lowpass();
    return norm(
      make(sr, 0.08, (t) => {
        const n = noise();
        return (n - lp(n, 0.3)) * env(t, 0.001, 0.008) + tick(t, 0, 1600);
      }),
      0.7,
    );
  },
} satisfies Record<string, Gen>;

export type SynthName = keyof typeof SYNTHS;
