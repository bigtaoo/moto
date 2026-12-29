// §3.3.265: a chunk refused by itself can be asked for again anywhere, but WebKit (so Safari) keeps the failure of one
// whose own import was refused for as long as the page lives, and nearly all of ours import others: there "try again"
// can do nothing. What the player asked for a second time in vain, with our server answering, is offered a reload
// instead (src/view/loadNote.ts).

import { currentScreen } from './funnel';
import { stuck } from './lazy';
import { paidUp } from './raceEnd';
import { store } from './saveStore';
import { within } from './within';

/** How long the last race's pay, and then the write of it, may each hold a reload up, ms. */
const OWED_MS = 2000;

/** The files a preload link asked for in vain. WebKit keeps the failure past the page, for as long as it likes: a page
 *  reloaded at once was given it again, with nothing asked of our server, 4 times in 6. */
const refused = new Set<string>();
globalThis.addEventListener?.(
  'error',
  (e) => {
    const l = e.target as Partial<HTMLLinkElement> | null;
    if (l?.rel === 'modulepreload' && l.href) refused.add(l.href);
  },
  true, // it does not bubble
);

/** Ask for them the plain way: the answer takes the kept failure's place. (Not `no-store`: that one is not kept.) */
const askAgain = (): Promise<unknown> =>
  Promise.all([...refused].map((u) => fetch(u, { cache: 'reload' }).then((r) => r.arrayBuffer())));

/** In a room, or in a race out of one: other people are waiting there. */
export const inRoom = (): boolean => !!document.querySelector('.mppage, .mpon');

/** Whether starting over helps and costs nothing: our server answers, nothing hangs that the next tap lets go of by
 *  itself (src/lazy.ts `renew`), nobody is racing or waiting in a room, and the save is being kept. */
export async function mayStartOver(): Promise<boolean> {
  const free = (): boolean => !stuck() && !store.trouble && currentScreen() !== 'race' && !inRoom();
  if (!free()) return false;
  const there = await fetch(location.pathname, { cache: 'no-store' }).then(
    (r) => r.ok,
    () => false,
  );
  return there && free();
}

export async function startOver(): Promise<void> {
  const there = within(askAgain(), OWED_MS, 'the chunks').catch(() => {});
  await within(paidUp(), OWED_MS, 'the counts').catch(() => {});
  await within(store.settled(), OWED_MS, 'the save').catch(() => {});
  await there;
  location.reload();
}
