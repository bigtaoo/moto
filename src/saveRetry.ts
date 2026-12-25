// X01: the player's "try again" on a save that did not go through (src/view/saveNote.ts; lazy with it): everything
// src/saveStore.ts still owes, once, now. True when nothing is owed any more.

import { store } from './saveStore';

export async function retrySave(): Promise<boolean> {
  const lanes = [store.main, store.side.bak, store.side.broken];
  for (const l of lanes) l.again();
  while (lanes.some((l) => l.failed && l.busy)) await new Promise((r) => setTimeout(r, 100));
  return !store.trouble;
}
