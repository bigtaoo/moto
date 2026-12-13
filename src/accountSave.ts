// T01 (§3.3.116): signing in from the board, and which save plays on after it. Not on the first screen:
// only src/view/boardView.ts loads it, from the sign-in button.
//
// Playgama's Bridge docs do not say what a sign-in does to storage. Its 2.5.3 source does: `authorize`
// gives the player an id and, where the platform keeps cloud saves, turns cloud storage on, so the next
// `storage.get` reads the account's copy, not the guest's (unconfirmed on the live platform). A guest who
// played here and has an account with a save from elsewhere would then go on with whichever copy the
// Bridge picked. Here the two are compared: the account's copy wins only if it is further on (more races,
// then written later), and the page starts over on it; otherwise this session's save is written into the
// account.

import { live } from './platform';
import { ahead, store } from './saveStore';
import { within } from './within';

const AUTH_MS = 60000; // the platform's own sign-in window: the player types in it, so give them a minute

export type Settled = 'account' | 'this' | 'none';

/** After a sign-in: play on the account's save if it is further on (`reload`), else write this one into it. */
export async function settleAccount(reload: () => void = () => location.reload()): Promise<Settled> {
  if (store.off || store.last === null) return 'none';
  await store.settled();
  const here = store.last;
  // a read that fails holds the saves (src/saveStore.ts): the account may hold more than this one
  const read = await store.load();
  if (!read.ok) return 'none';
  if (read.data !== null && ahead(read.data, here)) {
    store.hold();
    reload();
    return 'account';
  }
  store.write(here);
  return 'this';
}

/** Sign in through the platform, from a tap the player made. True when they are authorized afterwards.
 *  A sign-in that fails or is closed changes nothing: the board stays open and playable (1.2.3). */
export async function signIn(): Promise<boolean> {
  const b = live();
  if (!b?.player) return false;
  try {
    await within(b.player.authorize(), AUTH_MS, 'authorize');
  } catch (e) {
    console.warn('Authorization failed or was closed', e);
  }
  const ok = !!b.player.isAuthorized;
  if (ok) await settleAccount();
  return ok;
}
