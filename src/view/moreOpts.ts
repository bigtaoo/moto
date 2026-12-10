// The settings card's second page (S11), in its own chunk: music and effects volume, colour-blind shapes,
// full screen where the page may have it, the key preset, and deleting the save behind a second ask.
// The card is the menu's (view/menu.ts); its Back is the menu's data-a="back", everything else here is data-m.

import { setVolume } from './audio';
import { setKeyset } from './keyset';
import { ACCESS } from './access';
import { icon } from './icons';
import { t } from '../i18n';
import { pw } from '../i18n/pageWords';
import { storeSave, type Save } from '../meta';
import { changeMore } from '../settingsMore';
import { savesSettled } from '../platform';

const KEYSETS = ['A D J', 'Z X C'];

/** The listeners of the page last drawn: the card is the menu's own element, reused for every page. */
let live: AbortController | null = null;

const canFull = (): boolean => !!document.fullscreenEnabled && !!document.documentElement.requestFullscreen;

/** Draw the page into `card`. `offRoad`: opened from the title (deleting the save is offered only there). */
export function drawMore(card: HTMLElement, save: Save, offRoad: boolean): void {
  const sw = (m: string, label: string, val: string, on = true) =>
    `<button class="opt ${on ? '' : 'off'}" data-m="${m}"><span>${label}</span><b>${val}</b></button>`;
  const slider = (m: 'music' | 'sfx', label: string, v: number) =>
    `<label class="opt vol"><span>${label}</span><input type="range" min="0" max="10" step="1" value="${Math.round(
      v * 10,
    )}" data-m="${m}" aria-label="${label}"></label>`;
  const page = () => {
    const full = !!document.fullscreenElement;
    card.innerHTML = `<h2>${t('moreOpts')}</h2>
      <button class="primary" data-a="back">${icon('left')} ${t('back')}</button>
      <div class="opts">
        ${slider('music', t('music'), save.musicVol)}
        ${slider('sfx', t('effects'), save.sfxVol)}
        ${sw('cb', pw('cbMode'), t(save.cb ? 'on' : 'off'), save.cb)}
        ${canFull() ? sw('full', pw('fullscreen'), t(full ? 'on' : 'off'), full) : ''}
        ${sw('keys', pw('keyset'), KEYSETS[save.keys])}
        ${offRoad ? sw('wipe', pw('wipe'), icon('warn')) : ''}
      </div>`;
  };
  const ask = () => {
    card.innerHTML = `<h2>${pw('wipe')}</h2>
      <p class="wipeask">${pw('wipeAsk')}</p>
      <button class="primary" data-m="no">${icon('left')} ${t('back')}</button>
      <div class="opts"><button class="opt danger" data-m="yes"><span>${pw('wipeYes')}</span><b>${icon('warn')}</b></button></div>`;
  };
  const focus = (sel: string) => card.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true });
  page();
  focus('[data-a="back"]');
  live?.abort();
  const ac = (live = new AbortController());
  const gone = () => !card.isConnected || !card.querySelector('[data-m]');
  card.addEventListener(
    'input',
    (e) => {
      const r = e.target as HTMLInputElement;
      if (r.type === 'range') setVolume(r.dataset.m as 'music' | 'sfx', Number(r.value) / 10);
    },
    { signal: ac.signal },
  );
  card.addEventListener(
    'change',
    (e) => {
      const r = e.target as HTMLInputElement;
      if (r.type === 'range') changeMore.vol(save, r.dataset.m as 'music' | 'sfx', Number(r.value) / 10);
    },
    { signal: ac.signal },
  );
  card.addEventListener(
    'click',
    (e) => {
      if (gone()) {
        ac.abort();
        return;
      }
      const b = (e.target as Element).closest<HTMLElement>('[data-m]');
      if (!b || b.tagName === 'INPUT') return;
      const m = b.dataset.m!;
      switch (m) {
        case 'cb':
          changeMore.cb(save, !save.cb);
          ACCESS.cb = save.cb;
          break;
        case 'keys':
          changeMore.keys(save, save.keys ? 0 : 1);
          setKeyset(save.keys);
          break;
        case 'full': {
          const on = !document.fullscreenElement;
          const done = () => {
            changeMore.fullscreen(save, on);
            if (card.isConnected) {
              page();
              focus('[data-m="full"]');
            }
          };
          (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()).then(done, done);
          return;
        }
        case 'wipe':
          ask();
          focus('[data-m="no"]');
          return;
        case 'no':
          page();
          focus('[data-m="wipe"]');
          return;
        case 'yes': {
          ac.abort();
          storeSave(changeMore.wipe(save));
          card.innerHTML = `<h2>${pw('wipe')}</h2>`;
          // the fresh save is written before the page starts over on it
          void savesSettled().then(() => location.reload());
          return;
        }
      }
      page();
      focus(`[data-m="${m}"]`);
    },
    { signal: ac.signal },
  );
}
