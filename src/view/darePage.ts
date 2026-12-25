// §3.3.177: the card a friend's challenge link opens. The link is the game's page with the code as its
// payload (src/challenge.ts `dareLink`); src/app/dareOffer.ts decides when the card goes up and what its
// button starts. It is a page of its own over the title card or a results card, with one button: take the
// challenge on. A daily code from a day gone by says so and offers today's daily instead.
//
// Every word on it was already in the late tables (S15's challenge strings), so it adds none.

import { tl } from '../i18n/late';
import { num, t } from '../i18n';
import { dareCode, dareStage, secs, type Dare } from '../challenge';
import { stageName } from '../names';
import { need } from './dom';
import { openPage } from './subpage';
import '../style.ghost.css';

/** What the card says of the dare, and what its button is called. `old`: a daily code, and not today's. */
export function dareSays(d: Dare, old: boolean): { say: string; go: string } {
  if (old) return { say: tl('dareOld'), go: t('dRace') };
  const at = dareStage(d); // a licence class's road is named as itself
  return {
    say: d.daily
      ? tl('dareDaily', { n: num(d.val) })
      : tl('dareTextFree', { t: secs(d.val), stage: stageName(at.div, at.tier, 0, 0, at.road), code: dareCode(d) }),
    go: tl('dareGo'),
  };
}

/** Open the card over `app`. `go`: the button, after the card has closed. Back and the backdrop only close it. */
export function openDare(app: HTMLElement, d: Dare, old: boolean, go: () => void): void {
  const s = dareSays(d, old);
  const page = openPage(
    app,
    tl('dareCode'),
    `<p class="ptip">${tl('dareIn')}</p><p class="dareout">${s.say}</p><button class="primary">${s.go}</button>`,
  );
  need<HTMLButtonElement>(page.el, '.primary').onclick = () => {
    page.close();
    go();
  };
}
