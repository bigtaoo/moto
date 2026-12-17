// The two teaching lanes of the race HUD (T02, §3.3.118: out of view/hud.ts, which had reached the file
// limit): the controls line low on the screen, and the big card over a held or slowed race.

import {
  controlKind,
  STEER_WORD as STEER,
  SLAP_WORD as SLAP,
  SLAP_BIG_WORD as SLAP_BIG,
  STEER_BIG_WORD as STEER_BIG,
} from './input';
import { t } from '../i18n';

/** Which halves of the controls line are still unlearnt. `null` is the ask for a click instead. */
export type Hint = { steer: boolean; slap: boolean } | null;
/** The same, as the line holds it: `null` has already become the click ask. */
type Want = { steer: boolean; slap: boolean } | 'off' | 'click';

export class HudHint {
  private coachOn = false;
  /** Which lesson the big card is showing (3.3.82 added the steer one). */
  private coachKind: 'slap' | 'steer' = 'slap';
  private hintKey = '';
  private want: Want = 'off';

  /** `root`: the HUD, marked `hinting` while the line is up. `hint`, `card`: the line and the big card. */
  constructor(
    private readonly root: HTMLElement,
    private readonly hint: HTMLElement,
    private readonly card: HTMLElement,
  ) {}

  /** Both again in the current language. */
  localize(): void {
    this.card.textContent = t((this.coachKind === 'steer' ? STEER_BIG : SLAP_BIG)[controlKind()]);
    this.hintKey = '';
    this.paint(this.want);
  }

  /**
   * The line low on the screen: whichever controls the player has not used yet, a pulsing ask for a click
   * while the keys can't reach the game, or nothing. 3.3.65: it used to be one line for the first 8 s of
   * the first two races, but in r46 the median first steer came at 7 s and the median first slap at 12 s,
   * with the slowest tenth at 28 s and 34 s - most of the tail only started looking for the controls after
   * the line had gone. Now each half stays up until that control has been used.
   */
  show(need: Hint | 'off'): void {
    this.paint(need === null ? 'click' : need);
  }

  private paint(want: Want): void {
    const kind = controlKind();
    const key = typeof want === 'string' ? want : `${kind}:${want.steer ? 1 : 0}${want.slap ? 1 : 0}`;
    if (key === this.hintKey) return;
    this.hintKey = key;
    this.want = want;
    let on = want !== 'off';
    if (want === 'click') this.hint.textContent = t('clickForKeys');
    else if (typeof want !== 'string') {
      const parts: string[] = [];
      if (want.steer) parts.push(t(STEER[kind]));
      if (want.slap) parts.push(t(SLAP[kind]));
      on = parts.length > 0;
      if (on) this.hint.textContent = parts.join(' · ');
    }
    this.hint.classList.toggle('on', on);
    this.hint.classList.toggle('ask', want === 'click');
    this.root.classList.toggle('hinting', on);
  }

  /**
   * The big ask: `steer` on the last beat of the countdown (3.3.82) and `slap` the first time a rival comes
   * into reach, the race slowed (3.3.64). §3.3.145: at the top of the screen, the HUD marked `coaching`
   * so the race ribbon in that band steps aside.
   */
  coach(on: boolean, kind: 'slap' | 'steer' = 'slap'): void {
    if (on === this.coachOn && kind === this.coachKind) return;
    this.coachOn = on;
    this.coachKind = kind;
    if (on) this.card.textContent = t((kind === 'steer' ? STEER_BIG : SLAP_BIG)[controlKind()]);
    this.card.classList.toggle('on', on);
    this.root.classList.toggle('coaching', on);
  }
}
