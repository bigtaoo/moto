// P10: "Your data", off the About page: the player id, and the two things that can be deleted, each on a second
// tap (view/lab/sure.ts): the records on our collector, and all this device holds (src/clearDevice.ts). And the
// privacy policy and the terms, where the build has them (scripts/legalPages.ts): pages of our own, read inside
// the game, so no link leads out of it.

import { need } from './dom';
import { sure } from './lab/sure';
import { openPage } from './subpage';
import { clearDevice, forgetRecords, forgetUrl } from '../clearDevice';
import { getLang } from '../i18n';
import { ta } from '../i18n/about';
import { load } from '../lazy';
import { legal } from '../legal';
import type { Save } from '../meta';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function openData(app: HTMLElement, save: Save, reload: () => void = () => location.reload()): void {
  const { mail } = legal();
  const records = forgetUrl()
    ? `<button class="opt danger" data-go="records"><span>${ta('dtRec')}</span></button>
      <p class="ptip" data-say="records" role="status">${ta('dtRecTip')}</p>`
    : '';
  const write = mail ? `<p class="ptip">${ta('dtMail', { mail: esc(mail) })}</p>` : '';
  const { el } = openPage(
    app,
    ta('dtTitle'),
    `<div class="about">
      <p class="abtip">${ta('dtText')}</p>
      <p class="abrow"><span>${ta('dtId')}</span><b class="abver" data-id>${esc(save.uid)}</b></p>
      ${records}${write}
      <button class="opt danger" data-go="clear"><span>${ta('dtClear')}</span></button>
      <p class="ptip" data-say="clear" role="status">${ta('dtClearTip')}</p>
    </div>`,
  );
  el.classList.add('aboutpage');
  const say = (which: string, text: string): void => void (need(el, `[data-say="${which}"]`).textContent = text);
  const all = [...el.querySelectorAll<HTMLButtonElement>('[data-go]')];
  /** Neither button while one of them is at work. */
  const busy = async (work: () => Promise<void>): Promise<void> => {
    for (const b of all) b.disabled = true;
    await work();
    for (const b of all) b.disabled = false;
  };

  const rec = el.querySelector<HTMLButtonElement>('[data-go="records"]');
  if (rec)
    rec.onclick = () => {
      if (!sure(rec, '', undefined, ta('dtRecSure'))) return;
      void busy(async () => {
        const ok = await forgetRecords(save);
        need(el, '[data-id]').textContent = save.uid;
        say('records', ta(ok ? 'dtRecOk' : 'dtRecNo'));
      });
    };
  const clear = need<HTMLButtonElement>(el, '[data-go="clear"]');
  clear.onclick = () => {
    if (!sure(clear, '', undefined, ta('dtClearSure'))) return;
    void busy(async () => {
      if (await clearDevice(save)) reload();
      else say('clear', ta('dtClearNo'));
    });
  };
}

/** The privacy policy or the terms: German for a German game, English for every other. */
export async function openLegal(app: HTMLElement, which: 'privacy' | 'terms'): Promise<void> {
  const file = `./legal/${which}.${getLang() === 'de' ? 'de' : 'en'}.html`;
  const html = await load(`legal.${which}`, async () => {
    const r = await fetch(file);
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    return r.text();
  });
  const main = html && new DOMParser().parseFromString(html, 'text/html').querySelector('main');
  if (!main) return;
  main.querySelector('h1')?.remove(); // the card has the title
  const { el } = openPage(
    app,
    ta(which === 'privacy' ? 'abPrivacy' : 'abTerms'),
    '<div class="ablegal" tabindex="0"></div>',
  );
  el.classList.add('aboutpage');
  need(el, '.ablegal').append(...main.childNodes);
}
