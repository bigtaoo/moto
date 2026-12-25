// P11: the About page, off the settings' second page (view/moreOpts.ts), in a chunk of its own: which build this
// is, who made it, whose work is in it (src/notices.ts), the licences whole (NOTICE), and where to write. The
// address is the build's (src/legal.ts): without one there is no Feedback here. P10: the player's data, the privacy
// policy and the terms are one tap further (view/dataPage.ts); the last two only in a build that has them.

import '../style.about.css';
import { icon } from './icons';
import { need } from './dom';
import { openPage } from './subpage';
import { ta } from '../i18n/about';
import { load } from '../lazy';
import { legal, linksOut, mailLink } from '../legal';
import { deviceFields } from '../metrics';
import type { Save } from '../meta';
import { NOTICES } from '../notices';
import { deviceType } from '../platform';

declare const __BUILD__: string;
const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** The two facts a letter carries: the build, and the kind of device in the game's own few words. */
export function facts(ua = navigator.userAgent, touch = navigator.maxTouchPoints, type = deviceType()): string {
  const { device, form } = deviceFields(ua, touch, type);
  return [BUILD, device, form === 'unknown' || form === device ? '' : form].filter(Boolean).join(', ');
}

function feedback(): string {
  const { mail } = legal();
  if (!mail) return '';
  const what = facts();
  const head = `<div class="cuphead">${ta('feedback')}</div>`;
  return linksOut()
    ? `${head}<a class="opt" href="${esc(mailLink(mail, what))}"><span>${esc(mail)}</span><b>${icon('right')}</b></a>
      <p class="ptip">${ta('fbLink', { what })}</p>`
    : `${head}<p class="ptip">${ta('fbPlain', { what })}</p><p class="abmail">${esc(mail)}</p>`;
}

const row = (go: string, name: string): string =>
  `<button class="opt" data-go="${go}"><span>${name}</span><b>${icon('right')}</b></button>`;

export function openAbout(app: HTMLElement, save: Save): void {
  const { el } = openPage(
    app,
    ta('about'),
    `<div class="about">
      <p class="abrow"><span>${ta('abVersion')}</span><b class="abver">${esc(BUILD)}</b></p>
      <p class="abrow"><span>${ta('abBy')}</span><b>Dummy Brawl</b></p>
      <div class="cuphead">${ta('abParts')}</div>
      <ul>${NOTICES.map((n) => `<li><b>${n.name}</b><small>${n.by}, ${n.licence}</small></li>`).join('')}</ul>
      ${row('texts', ta('abTexts'))}
      ${row('data', ta('dtTitle'))}
      ${legal().pages ? row('privacy', ta('abPrivacy')) + row('terms', ta('abTerms')) : ''}
      ${feedback()}
    </div>`,
  );
  el.classList.add('aboutpage');
  need<HTMLButtonElement>(el, '[data-go="texts"]').onclick = () =>
    void load('notice', () => import('../../NOTICE?raw')).then((m) => {
      if (m) openText(app, ta('abTexts'), m.default);
    });
  const more = () => load('data', () => import('./dataPage'));
  need<HTMLButtonElement>(el, '[data-go="data"]').onclick = () => void more().then((m) => m?.openData(app, save));
  if (!legal().pages) return;
  for (const which of ['privacy', 'terms'] as const)
    need<HTMLButtonElement>(el, `[data-go="${which}"]`).onclick = () =>
      void more().then((m) => m?.openLegal(app, which));
}

/** A page of plain text, as it is written. */
export function openText(app: HTMLElement, title: string, text: string): void {
  const { el } = openPage(app, title, '<pre class="abtext" tabindex="0"></pre>');
  el.classList.add('aboutpage');
  need(el, '.abtext').textContent = text;
}
