// A screen in place of the game: no WebGL, it went and didn't come back, or the frame loop kept throwing (S01).

import { t } from '../i18n';
import { need } from './dom';

export function blocker(app: HTMLElement, key: 'noGl' | 'glLost' | 'crashed'): HTMLElement {
  const el = document.createElement('div');
  el.className = 'overlay blocker';
  el.innerHTML = `<div class="card small"><p>${t(key)}</p><button class="primary">${t('reload')}</button></div>`;
  need<HTMLButtonElement>(el, 'button').addEventListener('click', () => location.reload());
  app.appendChild(el);
  return el;
}
