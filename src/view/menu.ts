// The pause menu: resume, restart the race, music and effects, the graphics setting, and how to play.
// The same card, minus the race's own rows, is the title's settings: before 3.3.37 a player had to
// start a race and pause it to reach the sound switches, the graphics setting or how to play.
// S11: "More settings" opens a second page that view/moreOpts.ts draws from its own chunk (volumes,
// colour-blind shapes, full screen, the key preset, deleting the save); its buttons carry data-m, not
// data-a, so only its Back comes through here.

import { icon } from './icons';
import '../style.menu.css';
import { controlKind, STEER_WORD, SLAP_WORD } from './input';
import { DESKTOP } from '../device';
import { CAN_BUZZ } from '../haptics';
import type { QualityMode } from './quality';
import { CUP_RACES } from '../cup';
import { t, money, NATIVE, CODES, isLang, type Lang } from '../i18n';
import { tl, type LateKey } from '../i18n/late';

export interface MenuSettings {
  music: boolean;
  sfx: boolean;
  haptics: boolean;
  quality: QualityMode;
  shake: boolean;
  lang: Lang | null;
  auto: Lang /** Races in the cup being run (career.ts cupRaces): the first is shorter. */;
  cupOf: number;
  /** What beginning the race again costs, on a free race with a stake (§3.3.215), and whether there is the cash. */
  again?: { stake: number; ok: boolean };
}

export interface MenuActions {
  resume: () => void;
  restart: () => void;
  music: (on: boolean) => void;
  sfx: (on: boolean) => void;
  haptics: (on: boolean) => void;
  shake: (on: boolean) => void;
  quality: (q: QualityMode) => void;
  /** A language picked by hand, or null to go back to following the platform. */
  lang: (l: Lang | null) => void;
  /** Leave the race and go back to the title card. */
  home: () => void;
  /** Draw the second page into the card; `offRoad`: opened from the title, not a race. */
  more: (card: HTMLElement, offRoad: boolean) => void;
}

const QUALITIES: QualityMode[] = ['auto', 'low', 'high'];

const Q_NAMES: Record<QualityMode, LateKey> = { auto: 'qAuto', low: 'qLow', high: 'qHigh' };

export class Menu {
  /** Set by the game; the menu calls these. */
  on: MenuActions = {
    resume() {},
    restart() {},
    music() {},
    sfx() {},
    haptics() {},
    shake() {},
    quality() {},
    lang() {},
    home() {},
    more() {},
  };
  private settings: MenuSettings = {
    music: true,
    sfx: true,
    haptics: true,
    quality: 'auto',
    shake: true,
    lang: null,
    auto: 'en',
    cupOf: CUP_RACES,
  };
  /** The card's page: the switches, how to play, or the list of languages. */
  private page: 'main' | 'help' | 'langs' | 'more' = 'main';
  /** 'pause' is the race's menu; 'settings' is the same card off the road, with a Done instead. */
  private mode: 'pause' | 'settings' = 'pause';

  constructor(private readonly el: HTMLElement) {
    el.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button[data-a]');
      const a = b?.dataset.a;
      if (a) this.act(a);
    });
  }

  get open(): boolean {
    return !this.el.classList.contains('hidden');
  }

  show(on: boolean, s?: MenuSettings, mode: 'pause' | 'settings' = 'pause'): void {
    if (s) this.settings = { ...s };
    this.page = 'main';
    this.mode = mode;
    this.el.classList.toggle('hidden', !on);
    if (on) this.draw();
  }

  /** The text again in the current language. */
  localize(): void {
    if (this.open) this.draw();
  }

  private act(a: string): void {
    const s = this.settings;
    switch (a) {
      case 'resume':
        if (this.mode === 'settings') {
          this.show(false);
          return;
        }
        this.on.resume();
        return;
      case 'restart':
        this.on.restart();
        return;
      case 'music':
        s.music = !s.music;
        this.on.music(s.music);
        break;
      case 'sfx':
        s.sfx = !s.sfx;
        this.on.sfx(s.sfx);
        break;
      case 'haptics':
        s.haptics = !s.haptics;
        this.on.haptics(s.haptics);
        break;
      case 'shake':
        s.shake = !s.shake;
        this.on.shake(s.shake);
        break;
      case 'quality':
        s.quality = QUALITIES[(QUALITIES.indexOf(s.quality) + 1) % QUALITIES.length];
        this.on.quality(s.quality);
        break;
      case 'home':
        this.on.home();
        return;
      case 'help':
        this.page = 'help';
        break;
      case 'langs':
      case 'more':
        this.page = a as 'langs' | 'more';
        break;
      case 'back':
        // back on the main page, the row that led away keeps the focus
        a = this.page === 'main' ? 'resume' : this.page;
        this.page = 'main';
        break;
      default:
        if (a.startsWith('l:')) {
          const c = a.slice(2);
          s.lang = isLang(c) ? c : null;
          this.on.lang(s.lang);
          break;
        }
    }
    this.draw();
    const BACK: Record<string, string> = { help: 'back', langs: 'back' };
    (this.el.querySelector(`button[data-a="${BACK[a] ?? a}"]`) as HTMLButtonElement | null)?.focus({
      preventScroll: true,
    });
  }

  private draw(): void {
    const card = this.el.querySelector('.card') as HTMLElement;
    const s = this.settings;
    // P15b: the race's own menu is the one with too many rows for a square page (style.menu.css)
    card.classList.toggle('racemenu', this.page === 'main' && this.mode === 'pause');
    const sw = (a: string, label: string, val: string, on = true) =>
      `<button class="opt ${on ? '' : 'off'}" data-a="${a}"><span>${label}</span><b>${val}</b></button>`;
    // U07a (§3.3.158): an on/off row is a switch (style.menu.css); the way back off a page is the round sign
    // in its top-left corner, beside the page's name
    const tg = (a: string, label: string, on: boolean) =>
      `<button class="opt tg ${on ? '' : 'off'}" data-a="${a}" aria-pressed="${on}"><span>${label}</span><b></b></button>`;
    const head = (name: string, a = 'back') =>
      `<div class="mhead"><button class="back mback" data-a="${a}" aria-label="${t('back')}">${icon('left')}</button><h2>${name}</h2></div>`;
    if (this.page === 'langs') {
      const cur = s.lang;
      card.innerHTML = `${head(tl('language'))}
        <div class="opts langs">
          ${sw('l:', tl('langAuto'), s.auto.toUpperCase(), cur === null)}
          ${CODES.map((c) => sw(`l:${c}`, NATIVE[c], '', cur === c)).join('')}
        </div>`;
      return;
    }
    if (this.page === 'more') {
      card.innerHTML = '';
      this.on.more(card, this.mode === 'settings');
      return;
    }
    if (this.page === 'help') {
      const kind = controlKind();
      const tips = [
        `${t(STEER_WORD[kind])} · ${t(SLAP_WORD[kind])}`,
        tl('howTell'),
        tl(DESKTOP ? 'howChargeKeys' : 'howCharge'),
        tl('howShove'),
        tl('howTaunt'),
        tl('howHeat'),
        tl('howCup', { n: s.cupOf }),
        `${t('nem')}: ${tl('nemTip')}`,
      ];
      card.innerHTML = `${head(tl('howTo'))}<ul class="howto">${tips.map((x) => `<li>${x}</li>`).join('')}</ul>`;
      return;
    }
    const race = this.mode === 'pause';
    card.innerHTML = `${
      race
        ? `<h2>${t('paused')}</h2>
      <button class="primary" data-a="resume">${icon('play')} ${tl('resume')}</button>`
        : head(t('settings'), 'resume')
    }
      <div class="opts">
        ${tg('music', t('music'), s.music)}
        ${tg('sfx', tl('effects'), s.sfx)}
        ${CAN_BUZZ ? tg('haptics', tl('vibration'), s.haptics) : ''}
        ${tg('shake', t('shake'), s.shake)}
        ${sw('quality', tl('graphics'), tl(Q_NAMES[s.quality]))}
        ${sw('langs', tl('language'), (s.lang ?? s.auto).toUpperCase())}
        <button class="opt" data-a="more"><span>${t('moreOpts')}</span><b>${icon('right')}</b></button>
        <button class="opt" data-a="help"><span>${tl('howTo')}</span><b>?</b></button>
      </div>
      ${
        race
          ? `<div class="opts">
        <button class="opt" data-a="restart"${s.again?.ok === false ? ' disabled' : ''}><span>${icon('left')} ${t('restart')}</span>${s.again ? `<b>−${money(s.again.stake)}</b>` : ''}</button>
        <button class="opt" data-a="home"><span>${icon('left')} ${tl('toMenu')}</span></button>
      </div>`
          : ''
      }`;
  }
}
