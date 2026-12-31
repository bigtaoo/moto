// The host platform, through the Playgama Bridge (index.html loads it first). Ads, the host's pause and
// audio switches, and the ready signal all go through here (saves through src/saveStore.ts, which gets
// the Bridge from here), so the game itself never touches `window.bridge`. The Bridge loads from Playgama's CDN, as its docs recommend. Without it (blocked)
// everything falls back: saves to localStorage, no ads. On the Bridge's mock platform (local runs) ads are faked in dev builds, or with `?fakeads`,
// so the rewarded flows can be played through.

import { collect } from './collect';
import { within } from './within';
import { store } from './saveStore';
import { load } from './lazy';
import { adOn } from './remote';
import type { Bridge } from './bridgeApi';

const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
let bridge: Bridge | null = null;
let fake = false;
let rewardedBusy = false;
type Props = Record<string, string | number | boolean>;
/** Fields on every analytics event (src/telemetry.ts sets them: device, cohort, build ...). */
let common: () => Props = () => ({});
export const setCommonFields = (f: () => Props): void => {
  common = f;
};
/** Events from before the Bridge was up (a boot error, the boot marks) wait here, then go out. */
let early: [string, Props | undefined][] | null = [];

/** Callbacks the game sets: the host wants the game paused, or the sound off. */
export const host = {
  onPause: (_paused: boolean) => {},
  onAudio: (_enabled: boolean) => {},
};

/** §3.3.268: why the Bridge is not there: `missing` (its script did not load), `late` or `error`; null while all is well. */
export let initFail: { why: 'missing' | 'late' | 'error'; ms: number } | null = null;
/**
 * §3.3.268: a Bridge that answers after the game stopped waiting for it carries the telemetry, and nothing else: the
 * saves and the ads stay on the fallbacks they started on. Until it answers the events wait in `held`; without this the
 * very sessions that need explaining were the ones that sent nothing.
 */
let voice: Bridge | null = null;
let held: [string, Props][] | null = null;
function listenLate(b: Bridge, up: Promise<unknown>): void {
  held = [];
  void up.then(
    () => {
      voice = b;
      const q = held ?? [];
      held = null;
      for (const [n, d] of q) send(n, d);
    },
    () => {
      held = null;
    },
  );
}
/** Hand an event to the Bridge; what it does with it is its own business. */
function send(name: string, data: Props): void {
  try {
    (bridge ?? voice)?.analytics?.send(name, data);
  } catch {
    /* not supported here */
  }
}

const INIT_MS = 8000;
const READ_MS = 5000;

/** Set up the Bridge if it loaded. Never rejects: on any failure the game runs on the fallbacks. */
export async function initPlatform(): Promise<void> {
  const b = (window as unknown as { bridge?: Bridge }).bridge;
  if (!b) initFail = { why: 'missing', ms: 0 };
  if (b) {
    const t0 = performance.now();
    let up: Promise<unknown> | null = null;
    try {
      // a Bridge that never answers must not hold the game on a blank page: past this it runs on the fallbacks
      up = b.initialize();
      await within(up, INIT_MS, 'init');
      bridge = b;
      store.attach(b);
      const E = b.EVENT_NAME;
      b.platform.on(E.PAUSE_STATE_CHANGED, (p: boolean) => host.onPause(!!p));
      b.platform.on(E.AUDIO_STATE_CHANGED, (on: boolean) => host.onAudio(!!on));
      // an interstitial already open as the game starts: held paused and silent until it closes (the Bridge's
      // pause and audio events cover the ones that open later)
      if (b.advertisement?.interstitialState === 'opened') {
        host.onPause(true);
        host.onAudio(false);
        const done = (s: string) => {
          if (s !== 'closed' && s !== 'failed') return;
          host.onPause(false);
          host.onAudio(b.platform.isAudioEnabled !== false);
          try {
            b.advertisement.off?.(E.INTERSTITIAL_STATE_CHANGED, done);
          } catch {
            /* old Bridge */
          }
        };
        b.advertisement.on(E.INTERSTITIAL_STATE_CHANGED, done);
      }
    } catch (e) {
      console.warn('Bridge failed to start, running without it', e);
      bridge = null;
      store.attach(null);
      const ms = Math.round(performance.now() - t0);
      initFail = { why: ms >= INIT_MS - 50 ? 'late' : 'error', ms };
      if (up) listenLate(b, up);
    }
  }
  const mock = !bridge || bridge.platform.id === 'mock';
  fake = mock && (import.meta.env.DEV || params.has('fakeads')) && !params.has('noads');
}

/**
 * The Bridge is up and the save is read: the common fields can be filled, the held events go out. §3.3.268: `hold`
 * for a page that goes out of sight before that: what is held goes now, for it may never be back, and later ones wait on.
 */
export function flushEarly(hold = false): void {
  if (!early) return; // let go already: a page hidden after that must not shut the queue again
  const q = early;
  early = null;
  for (const [n, d] of q) track(n, d);
  if (hold) early = [];
}

/** S15: the Bridge itself, for the ghosts' own storage keys (src/ghostStore.ts, a chunk of its own). */
export const live = (): Bridge | null => bridge;
/** §3.3.274: a platform's page holds the game (not our own site, not a local run), so what it has a button for is its to offer. */
export const hosted = (): boolean => !!bridge && bridge.platform.id !== 'mock';
/** Bridge's device type (`mobile`, `tablet`, `desktop`), or null where it does not say. */
export const deviceType = (): string | null => (bridge?.device?.type ? String(bridge.device.type) : null);
export const audioEnabled = (): boolean => (bridge ? bridge.platform.isAudioEnabled !== false : true);
/** The player's language as the platform reports it; English when there is no Bridge (3.4.2). */
export const language = (): string =>
  String(bridge?.platform.language ?? 'en')
    .slice(0, 2)
    .toLowerCase();

let loaded = 0;
/**
 * §3.3.145: how far the first load has got, 0-100, for the platform's loading screen (Bridge docs: report it
 * between initialize and game_ready). Only ever rises; game_ready brings it to 100 first if boot didn't.
 */
export function loadProgress(percent: number): void {
  const p = Math.round(Math.min(100, Math.max(0, percent)));
  if (p <= loaded) return;
  loaded = p;
  try {
    bridge?.setGameLoadingProgress?.(p);
  } catch {
    /* an old Bridge, or a host that doesn't show it */
  }
}

/** The game is loaded and playable. */
export function gameReady(): void {
  loadProgress(100);
  try {
    bridge?.platform.sendMessage('game_ready');
  } catch {
    /* not relayed here */
  }
}

/** A game event for Playgama analytics (src/funnel.ts); dropped where there is no Bridge. */
export function track(name: string, data?: Props): void {
  if (early) {
    if (early.length < 40) early.push([name, data]);
    return;
  }
  const all = { ...common(), ...data };
  if (params.has('trace')) console.info('track', name, all);
  if (held && held.length < 200) held.push([name, all]);
  else send(name, all);
  // ...and a copy to our own collector, which is the only one that hears it on a host with no Bridge
  // (CrazyGames collects no custom events at all). Unconfigured, `collect` returns at its first line.
  collect(name, all);
}

/** Lifecycle message (`level_started`, `level_completed` ...), for the platforms that use them. */
export function lifecycle(msg: string, data?: Record<string, string>): void {
  try {
    bridge?.platform.sendMessage(msg, data);
  } catch {
    /* not relayed here */
  }
}

// ---- ads ---------------------------------------------------------------------------------------

// The between-races ad's own analytics (3.3.71). r46-r48 lost 32 of 151 race starts from the 4th race on
// right on the countdown (0 of 347 before it), where the first interstitial is asked for, and nothing said
// whether an ad was on screen. `ad_interstitial{placement, state, sec}` follows one ask: `asked`, then the
// Bridge's own states (`loading`, `opened`, `closed`, `failed`), or `quiet` when it said nothing for QUIET_MS
// (no ad was due). `sec` counts from the ask. session_end carries `ad_open` when the page went with one open.
const QUIET_MS = 3000;
let adAsk: { placement: string; at: number; heard: boolean } | null = null;
let adState = '';
let adWatched = false;
const adSec = (): number => (adAsk ? Math.round((performance.now() - adAsk.at) / 100) / 10 : 0);

/** An interstitial is loading or on screen now (the page leaving then is the ad's doing, or the player's escape from it). */
export const interstitialOpen = (): boolean => adState === 'loading' || adState === 'opened';

function watchInterstitial(): void {
  if (adWatched) return;
  const b = bridge;
  if (!b) return;
  adWatched = true;
  try {
    b.advertisement.on(b.EVENT_NAME.INTERSTITIAL_STATE_CHANGED, (s: string) => {
      adState = String(s);
      if (!adAsk) return; // an ad the game did not ask for (the one at start is platform.ts's own)
      adAsk.heard = true;
      track('ad_interstitial', { placement: adAsk.placement, state: adState, sec: adSec() });
    });
  } catch {
    adWatched = false; /* old Bridge: the asks still count */
  }
}

/** A between-races ad; the Bridge decides whether one is due. */
export function interstitial(placement: string): void {
  const b = bridge;
  if (fake || !b || !adOn(placement)) return;
  watchInterstitial();
  const ask = { placement, at: performance.now(), heard: false };
  adAsk = ask;
  track('ad_interstitial', { placement, state: 'asked', sec: 0 });
  try {
    b.advertisement.showInterstitial(placement);
  } catch {
    track('ad_interstitial', { placement, state: 'error', sec: 0 });
  }
  setTimeout(() => {
    if (adAsk === ask && !ask.heard) track('ad_interstitial', { placement, state: 'quiet', sec: adSec() });
  }, QUIET_MS);
}

/** Whether an ad can be shown now. P13: with the placement's name, whether its button may be there: asked where one is
 *  drawn, never at the tap (`showRewarded` leaves it out), so a button that is up when the answer comes in still pays. */
export const rewardedReady = (placement?: string): boolean =>
  !rewardedBusy && (fake || !!bridge?.advertisement.isRewardedSupported) && (!placement || adOn(placement));
/** S16: in-app purchases here (src/platformPay.ts, a chunk of its own, reads the Bridge through `payHost`). */
export const payOn = (): boolean => fake || !!bridge?.payments?.isSupported;
export const payHost = (): { bridge: Bridge | null; fake: boolean } => ({ bridge, fake });

/** Show a rewarded ad; resolves true only if the player watched it to the reward. */
export function showRewarded(placement: string): Promise<boolean> {
  const t0 = performance.now();
  /**
   * The ad funnel's other half (the offer is the game's): how the ad the player asked for went. §3.3.155:
   * `open` is seconds from the ask to the Bridge's `opened`, `tail` from its `rewarded` to the close -- how
   * long the ad's end screen held the player (the game cannot close the ad; it goes on as soon as it closes).
   */
  const result = (
    r: 'rewarded' | 'closed' | 'failed' | 'timeout' | 'unavailable',
    at: { open?: number; paid?: number } = {},
  ) => {
    const now = performance.now();
    const tenths = (ms: number) => Math.round(ms / 100) / 10;
    track('ad_result', {
      placement,
      result: r,
      sec: Math.round((now - t0) / 1000),
      ...(at.open !== undefined && { open: tenths(at.open - t0) }),
      ...(at.paid !== undefined && { tail: tenths(now - at.paid) }),
    });
  };
  if (!rewardedReady()) return (result('unavailable'), Promise.resolve(false));
  rewardedBusy = true;
  const done = (ok: boolean) => {
    rewardedBusy = false;
    return ok;
  };
  // S16: the stand-in ad of a local run is a chunk of its own, so the first screen never carries it
  if (fake)
    return load('fakeAd', () => import('./fakeAd'), { loud: false }).then((m) =>
      m
        ? m.fakeAd(placement, host.onPause).then((ok) => (result('rewarded'), done(ok)))
        : (result('failed'), done(false)),
    );
  const b = bridge;
  if (!b) return (result('unavailable'), Promise.resolve(done(false)));
  return new Promise<boolean>((resolve) => {
    const E = b.EVENT_NAME.REWARDED_STATE_CHANGED;
    let granted = false;
    let over = false;
    let failed = false;
    const at: { open?: number; paid?: number } = {};
    const finish = (timeout?: boolean) => {
      if (over) return;
      over = true;
      result(granted ? 'rewarded' : timeout ? 'timeout' : failed ? 'failed' : 'closed', at);
      try {
        b.advertisement.off?.(E, onState);
      } catch {
        /* old Bridge */
      }
      clearTimeout(guard);
      resolve(done(granted));
    };
    const onState = (s: string) => {
      if (s === 'opened') at.open ??= performance.now();
      else if (s === 'rewarded') {
        granted = true;
        at.paid ??= performance.now();
      } else if (s === 'closed' || s === 'failed') {
        failed = s === 'failed';
        finish();
      }
    };
    const guard = setTimeout(() => finish(true), 120_000); // never leave the game waiting on a lost event
    try {
      // T01: inside the try -- a Bridge that throws here left `rewardedBusy` set, and no ad again all session
      b.advertisement.on(E, onState);
      b.advertisement.showRewarded(placement);
    } catch {
      failed = true;
      finish();
    }
  });
}

// ---- leaderboard -------------------------------------------------------------------------------

/**
 * The two boards (public/playgama-bridge-config.json; on Playgama they run on Bridge SaaS): lifetime
 * takedowns, and the daily challenge's points. Both only ever climb, which is what lets `sent` below
 * hold the last number each one got and skip a write that would say the same thing again.
 */
/** T11: `event_points` (every event's best, added up); S20 (§3.3.147) made it in the console and added it
 *  here, so a new name resends it too (src/eventBoard.ts). */
export type BoardId = 'takedowns' | 'daily_points' | 'event_points';
export const BOARDS: BoardId[] = ['takedowns', 'daily_points', 'event_points'];
export type BoardType = 'not_available' | 'in_game' | 'native' | 'native_popup';
export interface BoardEntry {
  name: string;
  score: number;
  rank: number;
  me: boolean;
}

export const boardType = (): BoardType => {
  const ty = bridge?.leaderboards?.type;
  return ty === 'in_game' || ty === 'native' || ty === 'native_popup' ? ty : 'not_available';
};

/** How a board call failed, as one of two words (no messages in analytics). */
const why = (e: unknown): string => (e instanceof Error && e.message.endsWith('timed out') ? 'timeout' : 'error');

const sent: Record<BoardId, number> = { takedowns: -1, daily_points: -1, event_points: -1 };
/** The player's score after a race; skipped where there is no board, or when it hasn't changed. A failed
 *  write is tried again after the next race. `board_write{ok}` says whether it landed (3.3.63). */
export function submitScore(board: BoardId, score: number): void {
  if (boardType() === 'not_available' || score <= sent[board]) return;
  sent[board] = score;
  const t0 = performance.now();
  const ms = () => Math.round(performance.now() - t0);
  let p: Promise<unknown>;
  try {
    const lb = bridge?.leaderboards;
    if (!lb) throw new Error('no leaderboards');
    p = within(lb.setScore(board, score), READ_MS, 'leaderboard write');
  } catch (e) {
    p = Promise.reject(e);
  }
  p.then(
    () => track('board_write', { ok: true, ms: ms(), score, board }),
    (e: unknown) => {
      console.warn('Leaderboard write failed', e);
      if (sent[board] === score) sent[board] = -1;
      track('board_write', { ok: false, ms: ms(), score, board, err: why(e) });
    },
  );
}

/** The board's top entries (an `in_game` board only). `board_read` says whether they came, how many, and
 *  whether the player's own row was among them (3.3.63). */
export async function boardEntries(board: BoardId): Promise<BoardEntry[]> {
  const me = String(bridge?.player?.id ?? '');
  const t0 = performance.now();
  let raw: unknown;
  try {
    const lb = bridge?.leaderboards;
    if (!lb) throw new Error('no leaderboards');
    raw = await within(lb.getEntries(board), READ_MS, 'leaderboard read');
  } catch (e) {
    track('board_read', { ok: false, ms: Math.round(performance.now() - t0), board, err: why(e) });
    throw e;
  }
  const rows = (Array.isArray(raw) ? raw : []) as (Record<string, unknown> | null)[];
  const list = rows.slice(0, 50).map((e, i) => ({
    name: String(e?.name ?? '').slice(0, 24),
    score: Number(e?.score) || 0,
    rank: Number(e?.rank) || i + 1,
    me: !!me && String(e?.id ?? '') === me,
  }));
  track('board_read', {
    ok: true,
    ms: Math.round(performance.now() - t0),
    board,
    n: list.length,
    mine: list.some((e) => e.me),
    sent: Math.max(sent[board], 0),
  });
  return list;
}

/** The platform's own board overlay (a `native_popup` board). */
export function showBoardPopup(board: BoardId): void {
  try {
    bridge?.leaderboards?.showNativePopup(board).catch(() => {
      /* closed or none */
    });
  } catch {
    /* none */
  }
}

/** Every board's last score sent again, under the name the player now has. */
export function resendScore(): void {
  for (const b of BOARDS) {
    const s = sent[b];
    sent[b] = -1;
    if (s >= 0) submitScore(b, s);
  }
}

// ---- the player's name on the board --------------------------------------------------------------

/** The platform can sign the player in, and they are not signed in yet. The board offers it there and
 *  nowhere else: the game never asks for a sign-in by itself (Playgama 1.2.2). The sign-in itself is
 *  src/accountSave.ts (a chunk of its own). */
export const canSignIn = (): boolean => !!bridge?.player?.isAuthorizationSupported && !bridge.player.isAuthorized;
