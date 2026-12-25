// The words of the About page and what hangs off it (P11, P10), English: the keys every language has.
// Fetched with the settings' second page (src/i18n/about.ts).
export const ABOUT = {
  // P11
  about: 'About',
  abVersion: 'Version',
  abBy: 'Game, art, music and sound',
  abParts: 'Made with',
  abTexts: 'Licence texts',
  feedback: 'Feedback',
  fbLink: 'Besides your own words, the mail says only this: {what}',
  fbPlain: 'Write to this address, and please add this: {what}',
};

export type AboutKey = keyof typeof ABOUT;
export type AboutTable = Record<AboutKey, string>;
