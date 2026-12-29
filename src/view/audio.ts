// Sound: one Web Audio context with an effects bus and a music bus under a master limiter. Anything that
// should silence the game (the host's pause or mute, the player's pause or mute button, a hidden page, an
// ad) goes through `hold`/`setMuted`, so the rules live here. What is played and how it gets ready is
// ./audioFiles; which effect each moment makes, and the voice budget, is ./voices (both split out in T02,
// 3.3.118).
// 3.3.74: the four music mp3s are gone. Every track is composed from a seed now, which is 2.4 MB less to
// download and means no screen is on the same loop twice in a career.

import { hear } from '../cues';
import { buffers, decode, forget, late, prepare, type BedName, type Track } from './audioFiles';
import { effects } from './voices';
import { load } from '../lazy';
import { watchAudio } from './audioWatch';

/** The lobby's tunes, gen777 to gen784: seeds no race, boss or shift uses. */
const LOBBY = 777;
export const LOBBY_TUNES = 8;
const isLobby = (t: Track | null) => !!t && +t.slice(3) >= LOBBY && +t.slice(3) < LOBBY + LOBBY_TUNES;
/** Where this visit to the game started in them (null: not asked yet), and how many it has heard and left since. */
const lobby = { first: null as number | null, left: 0 };

/**
 * The lobby's tune, results card included: the next of the eight each time the player comes back from a
 * race, a shift or a launch (`music` counts), and the same one for as long as they stay. One that never got
 * to sound is not used up: a new player's first tap is often Race itself. A page load starts from the races
 * behind the save, so a new player's first is gen777, the one the user picked by ear (§3.3.256), and a
 * returning one does not open on the same tune every day.
 */
export function titleTrack(races: number): Track {
  lobby.first ??= races;
  return `gen${LOBBY + ((lobby.first + lobby.left) % LOBBY_TUNES)}`;
}

/** 3.3.74: 0.32 was set against a tune squashed to an RMS of 0.27. The band is normalised to a peak
 *  instead, which leaves it quieter on the bus, so the bus gives that back. Same loudness as before,
 *  dynamics kept: the music peaks near 0.37 here, well under the master limiter's -1 dBFS. The number is
 *  arithmetic, not taste -- 0.0858 / the tune's own RMS, which is 0.185-0.197 across the three tunes
 *  measured -- so it moves whenever the band changes. 3.3.75 levelled the kick against the snare, which
 *  lets the peak normalisation push the whole tune up again, so this fell a second time (0.53 -> 0.45).
 *  §3.3.156: the user asked for the music at half its default, so 0.45 -> 0.225 (-6 dB). This one is taste:
 *  the slider's 100% is now half as loud as before, for every save, and the effects stay where they were.
 *  §3.3.256: the piccolo rests six bars in eight, so a tune's RMS fell from 0.187 to 0.124 (-3.6 dB over
 *  all 84) -- and this number did not move, on purpose. There is less playing, not the same band turned
 *  down: the normalisation gain moved by +0.25 dB on average, so the drums and the banjo are as loud as
 *  they were. Giving the 3.6 dB back here would turn the drums up by that much, which nobody asked for. */
const MUSIC_VOL = 0.225;
const SFX_VOL = 0.75;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
/** S08: between the music bus and the master, the engine bed's dip (`duckMusic`). */
let musicDuck: GainNode | null = null;
/** T08 (§3.3.124): the engine bed's own bus into the effects bus, and a second dip on the music, both for `duck`. */
let bedBus: GainNode | null = null;
let musicHit: GainNode | null = null;
/** When the current `duck` lets go, and how deep it is, so a lighter one inside it doesn't lift it early. */
const ducking = { until: 0, depth: 0 };
/** The dummy's later takes are fetched once, when the first race asks for the bed. */
let lateAsked = false;
/** S08: the player's music and effects volume, 0..1, for S11's sliders (`setVolume`). */
const volume = { music: 1, sfx: 1 };
/** Why the game is silent right now ('host', 'pause', 'hidden', 'ad' ...); playing only when empty. */
const holds = new Set<string>();
const mutes = { host: false, player: false };
/** The player's music and effects switches (the pause menu), apart from the mute button. */
const channels = { music: true, sfx: true };
let wanted: Track | null = null;
let playing: {
  track: Track;
  src: AudioBufferSourceNode;
  gain: GainNode;
} | null = null;

/** Create or resume the audio context; needs a user gesture the first time. */
export function unlockAudio(): void {
  if (ctx) {
    apply();
    return;
  }
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // no gesture yet: try on the next one
  try {
    ctx = new AudioContext();
    master = ctx.createGain();
    // Nothing else stops a pile-up reaching the speakers: six effects and a music track summed past full
    // scale and the output hard-clipped (peak 1.33, doc 3.3.29). T08 (§3.3.124, "don't over-compress it"):
    // clip protection only -- at -1 dBFS with a quick release it touches nothing but the peaks that would
    // clip; making room for a crash or a voice is `duck`'s job now, not a compressor's.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.06;
    limiter.connect(ctx.destination);
    master.connect(limiter);
    sfxBus = ctx.createGain();
    sfxBus.connect(master);
    bedBus = ctx.createGain();
    bedBus.connect(sfxBus);
    musicBus = ctx.createGain();
    musicDuck = ctx.createGain();
    musicHit = ctx.createGain();
    musicBus.connect(musicDuck).connect(musicHit).connect(master);
    prepare(ctx);
    // §3.3.163: the interface's sounds (a sign landing, a button by its kind) start listening now
    void load('uiSounds', () => import('./uiSounds'), { loud: false }).then((m) => m?.wireUi(sfx));
    apply();
    watchAudio(ctx, () => holds.size > 0);
    if (wanted) music(wanted);
  } catch {
    ctx = null;
  }
}

/** Mute from the host platform or from the player's button; either one silences everything. */
export function setMuted(who: 'host' | 'player', on: boolean): void {
  mutes[who] = on;
  apply();
}

/** The player's music or effects switch. */
export function setChannel(which: 'music' | 'sfx', on: boolean): void {
  channels[which] = on;
  apply();
}

/** S08: the music or effects volume, 0..1 (S11 puts the sliders on it); the switches above still win. */
export function setVolume(which: 'music' | 'sfx', v: number): void {
  if (!Number.isFinite(v)) return; // a slider read while empty is NaN, and a NaN gain throws
  volume[which] = Math.max(0, Math.min(1, v));
  apply();
}

/**
 * S08: the music gives way to the engine by `amount` (0..1) of 3 dB. A small dip, gliding over ~0.3 s: the
 * engine is a bed under the tune, not a reason to pump it.
 */
export function duckMusic(amount: number): void {
  if (!ctx || !musicDuck) return;
  musicDuck.gain.setTargetAtTime(1 - 0.29 * Math.max(0, Math.min(1, amount)), ctx.currentTime, 0.3);
}

/**
 * T08 (§3.3.124): the engine bed and the music give way by `depth` (0..1) for `hold` seconds, in ~10 ms and
 * back over ~0.1 s: a crash or the dummy's voice is heard because the bed steps aside, not because the bus
 * squeezes everything. A deeper duck wins while it lasts; a lighter one inside it only stretches it.
 */
export function duck(depth: number, hold: number): void {
  if (!ctx || !bedBus || !musicHit) return;
  const now = ctx.currentTime;
  const d = Math.max(0, Math.min(0.9, depth));
  const live = now < ducking.until;
  const deep = live ? Math.max(d, ducking.depth) : d;
  const until = Math.max(live ? ducking.until : 0, now + hold);
  ducking.depth = deep;
  ducking.until = until;
  for (const g of [bedBus.gain, musicHit.gain]) {
    g.cancelScheduledValues(now);
    g.setTargetAtTime(1 - deep, now, 0.01);
    g.setTargetAtTime(1, until, 0.1);
  }
}

/** What the engine bed plays into: the context, the bed's bus and the decoded files. */
export interface BedOut {
  ctx: AudioContext;
  bus: AudioNode;
  buf: (n: BedName) => AudioBuffer | undefined;
}

/**
 * S08: where the engine bed (./engineBed) may play right now, or null when it must be silent -- before
 * audio is unlocked, under any hold (pause, hidden page, ad, host), muted, or with the effects off. The bed
 * stops its loops on null, so a long pause or a muted race keeps no sources running.
 */
export function bed(): BedOut | null {
  if (!ctx || !bedBus || holds.size || mutes.host || mutes.player || !channels.sfx || volume.sfx <= 0) return null;
  if (ctx.state !== 'running') return null;
  if (!lateAsked) {
    lateAsked = true;
    late(ctx);
  }
  // a file not there yet is fetched and decoded now, once (`decode` remembers), and is there a few frames on
  const c = ctx;
  return { ctx: c, bus: bedBus, buf: (n) => buffers.get(n) ?? void decode(n, c) };
}

/** Hold (or release) all sound for a reason; the context runs only with no holds left. */
export function hold(reason: string, on: boolean): void {
  if (on) holds.add(reason);
  else holds.delete(reason);
  apply();
}

function apply(): void {
  if (!ctx || !master) return;
  master.gain.value = mutes.host || mutes.player ? 0 : 1;
  if (sfxBus) sfxBus.gain.value = channels.sfx ? SFX_VOL * volume.sfx : 0;
  if (musicBus) musicBus.gain.value = channels.music ? MUSIC_VOL * volume.music : 0;
  if (holds.size) {
    if (ctx.state === 'running') void ctx.suspend();
  }
  // 'suspended', or iOS Safari's 'interrupted' after a call or another app's sound: back on with the next tap
  else if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => {});
}

/** Switch the music to a track (null: none). Starts once audio is unlocked and the track is loaded. */
export function music(track: Track | null): void {
  wanted = track;
  if (playing?.track === track) return;
  if (playing) {
    const old = playing;
    playing = null;
    if (isLobby(old.track) && !isLobby(track)) lobby.left++;
    if (ctx) {
      old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      old.src.stop(ctx.currentTime + 0.8);
    }
    forget(old.track);
  }
  if (!track || !ctx) return;
  void decode(track, ctx).then((b) => {
    if (!b || !ctx || !musicBus || wanted !== track || playing) return;
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.setTargetAtTime(1, ctx.currentTime, 0.3);
    src.connect(gain).connect(musicBus);
    src.start();
    playing = { track, src, gain };
  });
}

/**
 * The music for a race: its own tune per division, season and race within the cup, and a faster minor one
 * for the boss race. 3.3.74: the three mp3s used to take the cup's first race, so a career heard those same
 * three for a third of its races; now every rung of the ladder has four tunes nobody has heard before.
 */
export function raceTrack(div: number, tier = 0, race = 0, boss = false): Track {
  const id = div * 3 + tier;
  return boss ? `boss${id}` : `gen${id * 4 + race}`;
}

/** A security shift's music: a tune of its own per shift. */
export const shiftTrack = (n: number): Track => `gen${900 + (n % 8)}`;

export const sfx = effects(() => (ctx && sfxBus && !holds.size ? { ctx, bus: sfxBus, duck } : null));

// the flow layer's sounds (src/cues.ts): a purchase or a payout cues the coin
hear((c) => sfx[c]());
