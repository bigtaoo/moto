// P11: what the build was told in private (scripts/legalPages.ts): the address for feedback. It is not in the
// repository; a build that was not told has none, and the game then shows no way to write.
// P10: and whether this build carries the privacy policy and the terms (dist/legal/); without them, no link.

import { live } from './platform';

export interface Legal {
  mail: string | null;
  pages: boolean;
}

declare const __LEGAL__: Legal | undefined;
const NONE: Legal = { mail: null, pages: false };

export const legal = (): Legal => (typeof __LEGAL__ === 'object' && __LEGAL__ ? __LEGAL__ : NONE);

/** Whether a link may lead out of the game here: on our own site (the Bridge's `mock`), and where the platform
 *  says so (Playgama 1.2.6). With no Bridge we do not know whose page this is, so no. */
export const linksOut = (): boolean => {
  const p = live()?.platform;
  return p?.id === 'mock' || p?.isExternalLinksAllowed === true;
};

/** The letter a tap on Feedback starts: which build and what kind of device, and nothing else. */
export const mailLink = (mail: string, what: string): string =>
  `mailto:${mail}?subject=${encodeURIComponent(`Dummy Brawl ${what}`)}`;
