// T17 (§3.3.142): the first screen's only part of multiplayer, the door on the More page. src/view/title.ts
// leaves a slot in the More page's tiles; `fillMp` asks the relay once whether it answers (a socket that says
// `list` and hears `rooms` back) and only then puts the tile in it, so a player whose network or browser
// cannot reach the relay never sees a door that leads nowhere. A no is asked again on the next visit; a yes
// holds for the page's life, however late it comes (§3.3.264). The page itself (src/net/mpPage.ts) comes with the tap.

import { relayBase, relayUrl } from '../net/relay';
import { loadLate, tl } from '../i18n/late';
import { icon } from './icons';

/** How long the relay has to answer before the door stays shut, ms. Nobody waits for it: a refused connection says so
 *  itself, and this is only for one that never says anything. At 4 s a slow phone lost the door (§3.3.264): with the
 *  page busy that long, the timer ran out ahead of the answer that was already there. */
const PROBE_MS = 30000;

let asked: Promise<boolean> | null = null;

function probe(): Promise<boolean> {
  return new Promise((done) => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(relayUrl(relayBase()));
    } catch {
      done(false);
      return;
    }
    const end = (ok: boolean): void => {
      clearTimeout(timer);
      ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
      ws.close();
      done(ok);
    };
    const timer = setTimeout(() => end(false), PROBE_MS);
    ws.onopen = () => ws.send('{"type":"list"}');
    ws.onmessage = (e) => end(typeof e.data === 'string' && e.data.includes('"rooms"'));
    ws.onerror = ws.onclose = () => end(false);
  });
}

/** Whether the relay answers: asked once while it says yes, again after a no. */
function reachable(): Promise<boolean> {
  asked ??= probe().then((ok) => {
    if (!ok) asked = null;
    return ok;
  });
  return asked;
}

/** Put the door into `body`'s slot once the relay has answered; `open` is its tap. */
export function fillMp(body: HTMLElement, open: () => void): void {
  const slot = body.querySelector<HTMLElement>('.mpslot');
  if (!slot || typeof WebSocket === 'undefined') return;
  void Promise.all([reachable(), loadLate()]).then(([ok]) => {
    if (!ok || !slot.isConnected) return;
    const b = document.createElement('button');
    b.className = 'shift mpgo';
    b.innerHTML = `<span>${icon('user')} ${tl('mpTitle')}</span>`;
    b.onclick = open;
    slot.replaceChildren(b);
  });
}
