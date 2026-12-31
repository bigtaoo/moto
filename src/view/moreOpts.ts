// The settings card's second page (S11), in its own chunk: music and effects volume, colour-blind shapes,
// full screen on our own site where the page may have it, the key preset, deleting the save behind a second ask, and the way to
// the About page (P11).
// The card is the menu's (view/menu.ts); its Back is the menu's data-a="back", everything else here is data-m.

import { setVolume } from './audio';
import { setKeyset } from './keyset';
import { ACCESS } from './access';
import { icon } from './icons';
import { t } from '../i18n';
import { tl } from '../i18n/late';
import { loadAbout, ta } from '../i18n/about';
import type { Save } from '../meta';
import { changeMore } from '../settingsMore';
import { store } from '../saveStore';
import { load } from '../lazy';
import { hosted } from '../platform';

const KEYSETS = ['A D J', 'Z X C'];

/** The listeners of the page last drawn: the card is the menu's own element, reused for every page. */
let live: AbortController | null = null;

/** §3.3.274: only on our own site. A platform has its own full-screen button and wants no second one in the game. */
const canFull = (): boolean =>
  !hosted() && !!document.fullscreenEnabled && !!document.documentElement.requestFullscreen;

/** Draw the page into `card`. `offRoad`: opened from the title (only there: the About page, deleting the save). */
export async function drawMore(card: HTMLElement, save: Save, offRoad: boolean): Promise<void> {
  const was = card.firstElementChild;
  if (offRoad) await loadAbout();
  if (card.firstElementChild !== was) return; // another page meanwhile
  const sw = (m: string, label: string, val: string, on = true) =>
    `<button class="opt ${on ? '' : 'off'}" data-m="${m}"><span>${label}</span><b>${val}</b></button>`;
  const tg = (m: string, label: string, on: boolean) =>
    `<button class="opt tg ${on ? '' : 'off'}" data-m="${m}" aria-pressed="${on}"><span>${label}</span><b></b></button>`;
  const slider = (m: 'music' | 'sfx', label: string, v: number) =>
    `<label class="opt vol"><span>${label}</span><input type="range" min="0" max="10" step="1" value="${Math.round(
      v * 10,
    )}" data-m="${m}" aria-label="${label}"></label>`;
  const page = () => {
    const full = !!document.fullscreenElement;
    card.innerHTML = `<div class="mhead"><button class="back mback" data-a="back" aria-label="${t('back')}">${icon('left')}</button><h2>${t('moreOpts')}</h2></div>
      <div class="opts">
        ${slider('music', t('music'), save.musicVol)}
        ${slider('sfx', tl('effects'), save.sfxVol)}
        ${tg('cb', tl('cbMode'), save.cb)}
        ${canFull() ? tg('full', tl('fullscreen'), full) : ''}
        ${sw('keys', tl('keyset'), KEYSETS[save.keys])}
        ${offRoad ? sw('about', ta('about'), icon('right')) + sw('wipe', tl('wipe'), icon('warn')) : ''}
      </div>`;
  };
  const ask = () => {
    card.innerHTML = `<h2>${tl('wipe')}</h2>
      <p class="wipeask">${tl('wipeAsk')}</p>
      <button class="primary" data-m="no">${icon('left')} ${t('back')}</button>
      <div class="opts"><button class="opt danger" data-m="yes"><span>${tl('wipeYes')}</span><b>${icon('warn')}</b></button></div>`;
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
      const m = b?.dataset.m;
      if (!b || !m || b.tagName === 'INPUT') return;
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
        case 'about': {
          const app = card.closest('.overlay')?.parentElement ?? document.body;
          void load('about', () => import('./aboutPage')).then((a) => a?.openAbout(app, save));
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
          changeMore.wipe(save); // kept by the flow layer (src/settingsMore.ts)
          card.innerHTML = `<h2>${tl('wipe')}</h2>`;
          // the fresh save is written before the page starts over on it
          void store.settled().then(() => location.reload());
          return;
        }
      }
      page();
      focus(`[data-m="${m}"]`);
    },
    { signal: ac.signal },
  );
}
