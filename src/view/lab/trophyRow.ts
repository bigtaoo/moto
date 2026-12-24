// G14: what the race put on the shelf, on the results card: a mastery level, a medal, a feat's next tier, the
// room's own level. Most races it has nothing to say and is not there. Nothing to press.

import { money, num } from '../../i18n';
import { className } from '../../i18n/lab';
import type { RowCtx } from '../../lab/core/dept';
import type { Master, Note } from '../../lab/trophy/rules';
import { CLEAN, TROPHY_AT } from '../../lab/trophy/table';
import { stageName } from '../../names';
import { rideName } from '../../rideText';
import { icon } from '../icons';
import { cup, featText, medal, w, weaponName } from './trophyArt';

const line = (pic: string, what: string, more = ''): string =>
  `<li>${pic}<span>${what}</span>${more && `<em>${more}</em>`}</li>`;

const master = (m: Master): string => {
  const name = 'ride' in m ? rideName(m.ride) : weaponName(m.weapon);
  return line(icon('ride' in m ? 'wrench' : 'bang'), `${name ? `${name}: ` : ''}${w('level', { n: num(m.lv) })}`);
};

export function row(c: RowCtx): HTMLElement | null {
  const n = c.note as Note | undefined;
  if (!n) return null;
  const { medal: m } = n;
  const up = n.now.lv > n.was;
  const lines = [
    ...(m
      ? [
          line(
            medal(m.n, true),
            `${m.cls ? `${className(m.cls)} · ` : ''}${stageName(m.div, 0, 0, m.cls)}: ${w(`m${m.n}` as 'm3', { n: CLEAN })}`,
          ),
        ]
      : []),
    ...n.master.map((x, i) =>
      i ? master(x) : master(x).replace('</li>', `<em class="pay">+${money(n.cash)}</em></li>`),
    ),
    ...n.feats.map((f) => line(icon('star'), featText(f.id, f.n), num(f.n))),
    ...(n.back ? [line(icon('star'), w('waits'))] : []),
  ];
  if (!lines.length && !up) return null;
  const el = document.createElement('div');
  el.className = `trrow${n.trophy >= 0 ? ' won' : ''}`;
  const say = n.trophy >= 0 && n.trophy < TROPHY_AT.length ? `<b class="trnew">${w('trophy')}</b>` : '';
  el.innerHTML =
    `${say ? cup(n.trophy, true) : ''}<div>${say}${up ? `<b>${w('up', { n: num(n.now.lv) })}</b>` : ''}` +
    `${lines.length ? `<ul>${lines.join('')}</ul>` : ''}</div>`;
  return el;
}
