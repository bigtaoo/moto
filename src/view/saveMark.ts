// X01: the save is not being kept (src/saveStore.ts `trouble`): fetch what says so (./saveNote.ts, with its style and
// its words) and let it draw. Asked when the trouble comes or goes, and at every drawing of the title card, which
// wipes the mark in its corner. Without that chunk, the plain note in the words the first screen has.

import { t } from '../i18n';
import { withLate } from '../i18n/late';
import { currentScreen } from '../funnel';
import { load } from '../lazy';
import { store } from '../saveStore';
import { loadNote } from './loadNote';

let drawn = false;

export function saveMark(): void {
  if (!store.trouble && !drawn) return;
  void load(
    'saveNote',
    withLate(() => import('./saveNote')),
    { loud: false },
  ).then((m) => {
    if (m) {
      drawn = true;
      m.saveNote();
    } else if (store.trouble && currentScreen() !== 'race') loadNote(undefined, t('savesOff'));
  });
}
store.onTrouble = saveMark;
