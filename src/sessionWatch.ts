// §3.3.268: what watches a session once the game is up, in a chunk of its own so the first screen does not wait for it:
// the device (src/deviceInfo.ts), the trail of taps (src/trail.ts) and the beats. src/app/ starts it after the first
// frame. The parts that cannot wait (how long the page was hidden, the leave itself) are in src/health.ts.

import { sayDevice } from './deviceInfo';
import { currentScreen, playedSec } from './funnel';
import { hiddenMs, standing } from './health';
import { track } from './platform';
import { hearTaps } from './trail';

/** A page the browser closed without a word sends no session_end: at these seconds in sight a `beat` says where the
 *  player was, so the last one stands in for it. */
const BEATS = [60, 120, 240, 480, 960, 1920, 3840];
export function beats(): void {
  let n = 0;
  const timer = setInterval(() => {
    if (document.hidden || performance.now() - hiddenMs() < BEATS[n] * 1000) return;
    track('beat', { n: ++n, screen: currentScreen(), played: playedSec(), ...standing() });
    if (n >= BEATS.length) clearInterval(timer);
  }, 10_000);
}

export function watchSession(gpu: string): void {
  hearTaps();
  sayDevice(gpu);
  beats();
}
