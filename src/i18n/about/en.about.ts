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
  // P10
  dtTitle: 'Your data',
  dtText:
    'On this device: your save, the ghosts of your best rides and a random player ID. On our server: how the game was played under that ID, with no name and no IP address.',
  dtId: 'Player ID',
  dtRec: 'Delete my play records',
  dtRecSure: 'Tap again to delete',
  dtRecTip:
    'This goes to our server. The records are gone by tomorrow night, backups within 30 days. Do this before you clear the device: the ID goes with the save.',
  dtRecOk: 'Our server has it and deletes tonight. You play on with a new ID.',
  dtRecNo: "That didn't work. Please try again later.",
  dtMail: 'Or write to {mail} and add your player ID.',
  dtClear: 'Clear this device',
  dtClearSure: 'Tap again: everything goes',
  dtClearTip:
    'Save, settings, ghosts and player ID go. An empty save also replaces the copy the game site may keep online. What you bought with real money stays, except cash you got for it. Scores on the leaderboard stay with the site.',
  dtClearNo: 'Not everything could be cleared. Please try again.',
  abPrivacy: 'Privacy policy',
  abTerms: 'Terms of use',
};

export type AboutKey = keyof typeof ABOUT;
export type AboutTable = Record<AboutKey, string>;
