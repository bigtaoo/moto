// G16: what the training paid for this race, on the results card: the falls first, then the stunts, the knockdowns
// and the near misses it paid for. Nothing to press.

import '../../style.train.css';
import { money, num, t } from '../../i18n';
import { coreWord, wordsOf } from '../../i18n/lab';
import { tl } from '../../i18n/late';
import type { TrainKey } from '../../i18n/lab/train/en.train';
import type { RowCtx } from '../../lab/core/dept';
import type { Note } from '../../lab/train/rules';
import { deptIcon } from './deptIcons';

export function row(c: RowCtx): HTMLElement | null {
  const note = c.note as Note | undefined;
  if (!note || !(note.cash || note.data)) return null;
  const { fall, stunt, ko, near } = note.for;
  const made = [
    fall ? tl('dRaceFalls', { n: fall }) : '',
    stunt ? wordsOf<TrainKey>('train')('stunts', { n: stunt }) : '',
    ko ? t('kos', { n: ko }) : '',
    near ? tl('nearMisses', { n: near }) : '',
  ].filter(Boolean);
  const got = [note.cash ? `+${money(note.cash)}` : '', note.data ? `+${num(note.data)} ${coreWord('data')}` : ''];
  const el = document.createElement('div');
  el.className = 'labtrain';
  el.innerHTML =
    `<b>${deptIcon('train')} ${got.filter(Boolean).join(' · ')}</b>` + made.map((s) => `<span>${s}</span>`).join('');
  return el;
}
