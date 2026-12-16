// T17 (§3.3.142): what the connection is doing, told in a small chip under the top edge of the screen -- out
// of the road the player reads, never on their rider. Someone lost, back or gone; our own connection
// reconnecting or back; and the ends that take the race away (the server restarting, another tab, too many
// messages, a lost connection, a race out of step, a newer version). A chip stays its few seconds and goes;
// "reconnecting" stays until the connection is back or given up. They live on the app, so the one that
// says why the race ended is still read over the title card it went back to.

import { icon } from '../view/icons';
import { tl, type LateKey } from '../i18n/late';
import type { EndWhy } from './session';

/** How long a chip stays. */
const SHOW_MS = 3800;
/** A chip that explains an end, or asks for a refresh, stays longer. */
const LONG_MS = 7000;

export type NoteKind = 'info' | 'good' | 'bad';

/** What each way a connection ends says (src/net/session.ts EndWhy and the relay's error codes). */
export const END_KEY: Partial<Record<EndWhy, LateKey>> = {
  deploy: 'mpDeploy',
  replaced: 'mpReplaced',
  rate: 'mpRate',
  lost: 'mpLost',
  version: 'mpVersion',
  full: 'mpFull',
  started: 'mpStarted',
  nope: 'mpNope',
  gone: 'mpLost',
  rooms: 'mpBusy',
  busy: 'mpBusy',
};

/** The words for an end or a refusal, `mpLost` for anything without words of its own. */
export const endText = (why: string): string => tl(END_KEY[why as EndWhy] ?? 'mpLost');

export class Notes {
  private readonly el: HTMLElement;
  private readonly timers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();
  private sticky: HTMLElement | null = null;

  constructor(app: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'mpnotes';
    this.el.setAttribute('aria-live', 'polite');
    app.appendChild(this.el);
  }

  /** A chip for a few seconds. `refresh`: it carries the button that reloads the page (a newer version). */
  say(text: string, kind: NoteKind = 'info', refresh = false): void {
    const c = this.chip(text, kind);
    if (refresh) {
      const b = document.createElement('button');
      b.className = 'mprefresh';
      b.textContent = tl('mpRefresh');
      b.onclick = () => location.reload();
      c.appendChild(b);
    }
    this.timers.set(
      c,
      setTimeout(() => this.drop(c), refresh || kind === 'bad' ? LONG_MS : SHOW_MS),
    );
  }

  /** Our own connection dropped: a chip that stays until `steady()`. */
  reconnecting(): void {
    if (this.sticky) return;
    this.sticky = this.chip(tl('mpReconnecting'), 'bad');
    this.sticky.classList.add('wait');
  }

  /** The connection is back (`back`) or given up: the waiting chip goes. */
  steady(back: boolean): void {
    if (this.sticky) this.drop(this.sticky);
    this.sticky = null;
    if (back) this.say(tl('mpOnline'), 'good');
  }

  /** The connection ended for `why`: the chip that says so (a version gets the refresh button). */
  ended(why: string): void {
    this.steady(false);
    this.say(endText(why), 'bad', why === 'version');
  }

  /** Everything goes at once (a new page of multiplayer starts its own). */
  dispose(): void {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    this.el.remove();
  }

  private chip(text: string, kind: NoteKind): HTMLElement {
    const c = document.createElement('div');
    c.className = `mpnote ${kind}`;
    const glyph = kind === 'good' ? icon('play') : kind === 'bad' ? icon('warn') : icon('user');
    c.innerHTML = `${glyph}<span></span>`;
    (c.querySelector('span') as HTMLElement).textContent = text;
    // the newest on top, at most three: a flapping connection does not stack a column down the screen
    this.el.prepend(c);
    while (this.el.children.length > 3) this.drop(this.el.lastElementChild as HTMLElement);
    return c;
  }

  private drop(c: HTMLElement): void {
    clearTimeout(this.timers.get(c));
    this.timers.delete(c);
    if (c === this.sticky) this.sticky = null;
    c.remove();
  }
}
