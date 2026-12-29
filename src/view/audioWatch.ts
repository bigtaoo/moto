// §3.3.268: whether the sound is really running. On iOS a call, Siri or another app takes the audio away
// ('interrupted'), and nothing in the game's numbers said so, or whether it ever came back. `audio_state` goes out
// when the first tap did not start the sound, when something other than the game stopped it, and when it is back;
// session_end carries how it stood (`audio`).

import { track } from '../platform';
import { currentScreen } from '../funnel';
import { facts } from '../health';

/** How long the first tap has to bring the sound up. */
const UNLOCK_MS = 2000;
const MOST = 6;
let sent = 0;
let offAt = -1;

function say(state: string, from: 'unlock' | 'system' | 'back', ms: number): void {
  if (sent++ >= MOST) return;
  track('audio_state', {
    state,
    from,
    ms: Math.round(ms),
    screen: currentScreen(),
  });
}

/** Watch a context from the tap that made it; `quiet` says whether the game itself wants it silent now. */
export function watchAudio(ctx: AudioContext, quiet: () => boolean): void {
  const t0 = performance.now();
  const stopped = (): boolean => ctx.state !== 'running' && ctx.state !== 'closed' && !quiet() && !document.hidden;
  const seen = (): void => {
    facts.audio = ctx.state;
    if (stopped() && offAt < 0 && facts.audio_ok) {
      offAt = performance.now();
      say(ctx.state, 'system', offAt - t0);
    } else if (ctx.state === 'running') {
      facts.audio_ok = true;
      if (offAt >= 0) say('running', 'back', performance.now() - offAt);
      offAt = -1;
    }
  };
  ctx.addEventListener?.('statechange', seen);
  seen();
  setTimeout(() => {
    if (facts.audio_ok || !stopped()) return;
    offAt = performance.now();
    say(ctx.state, 'unlock', offAt - t0);
  }, UNLOCK_MS);
}
