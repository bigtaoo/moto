// The archive's words (src/i18n/lab.ts).

export const WORDS = {
  // G04
  what: "The dummy's file. Every race adds to it, won or lost, and so does every fall.",
  first: 'Race. Each new level puts a gift on the results card.',
  level: 'Level {n}',
  xp: '{n} / {m} XP',
  gain: '+{n} XP',
  up: 'Level up!',
  waits: 'Gifts waiting in the archive: {n}',
  claim: 'Take your gifts: {n}',
  ahead: 'The road ahead',
  earn: 'Every race: {a} XP for finishing, up to {b} for your place, {c} a knockdown, {d} a fall. Side modes pay half.',
  free: '{name} for free ×{n}',
  cardsOf: '{name} cards ×{n}',
  iron: 'Iron crate',
  safe: 'Safe',
  cart: 'Try the {name} next cup race',
  mate: '{name} rides along ×{n}',
  slot: 'A fourth sponsor contract',
  gear: 'Gear slots +{n}',
  points: 'Training points saved: {n}',
  title: 'Crash Legend',
  got: 'Your gifts',
  // §3.3.210
  more: '{n} more',
};

export type ArchiveKey = keyof typeof WORDS;
