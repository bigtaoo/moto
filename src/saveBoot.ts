// Which save a session plays on (S01), and what it writes before it starts.
//
// - The save reads: play on it, and copy it into the backup slot when the slot holds something else, so the
//   slot is always the last save that read whole (one extra write a session at most).
// - The save is there but broken: set the text aside in its own slot, report it, and play on the backup if
//   that reads. With no good backup, play on a fresh career and write nothing over the broken one this
//   session -- before S01 the boot wrote the fresh career straight over it.
// - It could not be read at all (the platform's storage failed): a fresh career, nothing written, as before.
//   §3.3.131: the boot waits at most about 6 s for it, and it is read again behind the game; if that read
//   finds nothing there, this session's career becomes the save (src/saveStore.ts `readLater`).
// - T01: the main key is empty and the backup reads: play on the backup. The backup is only replaced by a
//   save written after it.

import { readSave, type Save } from './meta';
import { store } from './saveStore';
import * as errs from './errorReport';

export interface SaveChoice {
  save: Save;
  /** Nothing is to be written to the save this session. */
  off: boolean;
  /** The save was broken or missing and the backup took its place. */
  restored: boolean;
  /** The save was there and was not readable JSON. */
  corrupt: boolean;
  /** Text to put in the backup slot, or the broken save's text to set aside. */
  backup?: string;
  broken?: string;
}

/** The choice, from what the platform read; no side effects. */
export function chooseSave(read: { ok: boolean; data: string | null; backup: string | null }): SaveChoice {
  const main = readSave(read.data);
  if (!read.ok) return { save: main.save, off: true, restored: false, corrupt: false };
  const bak = read.backup ? readSave(read.backup) : null;
  // T01: no save in the main key but one in the backup slot: that one, not a fresh career that would go
  // over the backup on its first write
  if (read.data === null && bak?.ok) return { save: bak.save, off: false, restored: true, corrupt: false };
  if (main.ok) {
    // §3.3.257: a page of r65 still open wrote over it, without the lab: the backup's, if it is the same player's
    // (r65 is the only version with none). The backup then stays until a save with the lab is written.
    const lab = '"lab":';
    const lost = bak?.ok && bak.save.uid === main.save.uid && read.backup?.includes(lab) && !read.data?.includes(lab);
    if (lost) main.save.lab = bak.save.lab;
    // T01: the backup only moves forward: a main save written before it (`at`) does not go over it
    const newer = !lost && (!bak?.ok || main.save.at >= bak.save.at);
    const backup = read.data && read.data !== read.backup && newer ? read.data : undefined;
    return { save: main.save, off: false, restored: false, corrupt: false, ...(backup ? { backup } : {}) };
  }
  const broken = read.data ?? undefined;
  if (bak?.ok) return { save: bak.save, off: false, restored: true, corrupt: true, broken };
  return { save: main.save, off: true, restored: false, corrupt: true, broken };
}

/** Read the save through the platform and settle the session on one. `off`: saves are off this session. */
export async function loadSave(): Promise<{ save: Save; off: boolean }> {
  store.onWriteFailed = errs.saveWriteFailed;
  const t0 = performance.now();
  const read = await store.load();
  const ms = Math.round(performance.now() - t0);
  errs.bootNote('read_ms', ms);
  errs.bootNote('read_tries', store.reads);
  const c = chooseSave(read);
  if (!read.ok) errs.saveReadFailed(read.why, ms);
  if (c.broken !== undefined) store.slot('broken', c.broken);
  if (c.backup !== undefined) store.slot('bak', c.backup);
  if (c.corrupt) errs.saveCorrupt(c.restored, c.broken?.length ?? 0);
  if (c.off) store.hold();
  if (!read.ok) store.readLater(errs.saveReadLate, errs.saveReadNever);
  return { save: c.save, off: c.off };
}
