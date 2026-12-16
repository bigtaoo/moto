// T17 (§3.3.142): where the multiplayer relay is, in a file of its own so the first screen's probe
// (src/view/mpSlot.ts) can find it without the net chunk. `?relay=ws://127.0.0.1:8799` points a test build
// at a local relay (`PORT=8799 node server/main.ts`).

import { SIM_VERSION } from '../sim/config';

/** The relay on the collector. */
export const RELAY = 'wss://dx.gamestao.com';

/** The relay this page talks to: RELAY, or the address's `?relay=`. */
export function relayBase(): string {
  const q = new URLSearchParams(location.search).get('relay');
  return (q || RELAY).replace(/\/+$/, '');
}

/** The socket's address for `base`: this build's SIM_VERSION rides along, so another build's rooms stay apart. */
export const relayUrl = (base: string): string => `${base}/ws?v=${SIM_VERSION}`;
