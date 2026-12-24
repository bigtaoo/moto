// T02 (§3.3.118): the pause menu and the title's settings card (view/menu.ts) are a chunk of their own: race 1
// never opens either, and the first download is 1.2 kB lighter for it. This stand-in keeps the menu's
// actions until the chunk is in, fetches it at every race start (src/app/director.ts) so the first pause
// finds it there, and on a `show` before then shows it once it lands -- the latest ask wins, and a `show
// (false)` meanwhile cancels it. A chunk that fails twice says so with a "try again" of its own, as a
// paused race whose menu never came would have no button to tap.

import type { Menu, MenuActions, MenuSettings } from './menu';
import { LazySlot } from '../lazySlot';
import { withLate } from '../i18n/late';

type Mode = 'pause' | 'settings';
type Ask = [on: true, s: MenuSettings | undefined, mode: Mode];

export class MenuSlot {
  private readonly slot: LazySlot<Menu>;
  private acts: MenuActions | null = null;
  /** The last `show(true)` made before the chunk was in. */
  private want: Ask | null = null;

  constructor(el: HTMLElement) {
    this.slot = new LazySlot('menu', () =>
      withLate(() => import('./menu'))().then(({ Menu }) => {
        const m = new Menu(el);
        if (this.acts) m.on = this.acts;
        return m;
      }),
    );
  }

  /** Set by the game; the menu calls these (kept until the menu is in). */
  set on(a: MenuActions) {
    this.acts = a;
    if (this.slot.value) this.slot.value.on = a;
  }

  get open(): boolean {
    return this.slot.value?.open ?? false;
  }

  /** Fetch the chunk ahead of the first pause; a failure here is reported, not shown. */
  preload(): Promise<Menu | null> {
    return this.slot.get(false);
  }

  show(on: boolean, s?: MenuSettings, mode: Mode = 'pause'): void {
    const menu = this.slot.value;
    if (menu) return menu.show(on, s, mode);
    this.want = on ? [true, s, mode] : null;
    if (!on) return;
    void this.slot
      .get(true, () => this.want && this.show(...this.want))
      .then((m) => {
        const w = this.want;
        this.want = null;
        if (m && w) m.show(...w);
      });
  }

  /** The text again in the current language. */
  localize(): void {
    this.slot.value?.localize();
  }
}
