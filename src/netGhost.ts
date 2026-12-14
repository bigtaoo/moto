// T12 (§3.3.132): the daily race's other ghost, one of the day's best runs from our own collector
// (server/ghosts.ts), for a player to chase instead of their own best.
//
// Nothing here may hold the race up or break it. The fetch starts when the ghost's chunk loads (src/app/
// ghostRun.ts), long before the daily is started, and the race only ever looks at what has already come back:
// offline, slow (TIMEOUT), an error, a 204, or anything that is not exactly one of today's daily runs on this
// build, and the race rides with the player's own ghost as before. What comes back is a stranger's JSON, so it
// is read field by field (src/ghostCheck.ts) and must be today's road (src/dailyDay.ts) and this SIM_VERSION.
//
// A run is sent when it beats the player's own best of the day: the ghost (inputs and the day's options) and
// the anonymous id the telemetry already carries, nothing else (docs/遥测事件.md). With no collector configured
// (a dev build, `?telemetry=off`) nothing is fetched or sent.

import { playerId, telemetryUrl } from './collect';
import { dailyOpts } from './dailyDay';
import { fresh, type Ghost } from './ghostCode';
import { GHOST_MAX, readGhost } from './ghostCheck';
import { sameRoad } from './ghostStore';
import { SIM_VERSION } from './sim/config';

/** A fetch not done by then is dropped: the daily rides with the player's own ghost. */
export const TIMEOUT_MS = 5_000;

/** The ghost board's address: the collector's, `/c` becoming `/g`. '' when there is no collector. */
export function boardUrl(): string {
  const c = telemetryUrl();
  return c && /\/c$/.test(c) ? c.replace(/\/c$/, '/g') : '';
}

export class NetGhost {
  private day = -1;
  private near = -1;
  private got: Ghost | null = null;
  private asked: Promise<Ghost | null> | null = null;

  /**
   * Start fetching the day's run to chase, the lowest of the day's best that scores above `near` (the player's
   * own best). Once a day, and again only when the player's best has gone up; resolves to the ghost or null,
   * and never rejects.
   */
  prefetch(day: number, near: number): Promise<Ghost | null> {
    if (this.day === day && this.near >= near && this.asked) return this.asked;
    this.day = day;
    this.near = near;
    this.got = null;
    this.asked = this.load(day, near).then(
      (g) => {
        if (this.day === day && this.near === near) this.got = g;
        return g;
      },
      () => null,
    );
    return this.asked;
  }

  /** What has come back for `day`, without waiting: null while it is on its way, or when there was none. */
  peek(day: number): Ghost | null {
    return this.day === day ? this.got : null;
  }

  private async load(day: number, near: number): Promise<Ghost | null> {
    const at = boardUrl();
    if (!at || typeof fetch !== 'function') return null;
    const stop = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => stop?.abort(), TIMEOUT_MS);
    try {
      const q = `v=${SIM_VERSION}&day=${day}&near=${Math.max(0, Math.floor(near))}`;
      const res = await fetch(`${at}?${q}`, { signal: stop?.signal, credentials: 'omit' });
      if (res.status !== 200) return null;
      const text = await res.text();
      if (text.length > GHOST_MAX + 100) return null;
      return NetGhost.read(JSON.parse(text), day);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /** The board's answer `{s, g}` as a ghost of `day`'s daily run on this build, or null. */
  static read(v: unknown, day: number): Ghost | null {
    if (!v || typeof v !== 'object') return null;
    const { s, g: raw } = v as { s?: unknown; g?: unknown };
    const g = readGhost(raw);
    if (!g || !fresh(g) || g.s !== s || g.s <= 0) return null;
    return sameRoad(g.o, dailyOpts(day)) ? g : null;
  }

  /** Send a run that beat the player's own best of the day. Fire and forget: a failure is not retried. */
  send(g: Ghost): void {
    const at = boardUrl();
    const uid = playerId();
    if (!at || !uid || typeof fetch !== 'function' || g.s <= 0) return;
    const body = JSON.stringify({ uid, g });
    if (body.length > GHOST_MAX + 200) return;
    try {
      // text/plain: a simple request, no preflight (src/collect.ts posts the same way)
      void fetch(at, {
        method: 'POST',
        body,
        keepalive: true,
        credentials: 'omit',
        headers: { 'content-type': 'text/plain' },
      }).catch(() => {});
    } catch {
      /* no network at all */
    }
  }
}

/** The one the game uses. */
export const netGhost = new NetGhost();
