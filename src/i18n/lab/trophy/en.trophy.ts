// The trophy room's words (src/i18n/lab.ts). The rides, weapons, roads and most of the feats have their names
// already; `titles` and `days` are the two that had none.

export const WORDS = {
  // G14
  what: 'Everything you do counts here: the rides you ride, the cups you place in, even the falls.',
  first: 'Just race. The shelf fills up by itself.',
  level: 'Level {n}',
  points: '{n} / {m} points',
  bonus: 'Race cash +{a}%, crash data +{b}%',
  shelf: 'A trophy for every 10 levels',
  back: 'Your old races count too',
  backAll: 'Mastery levels: {a}. Medals: {b}. Feat tiers: {c}.',
  take: 'Take {n}',
  took: 'Back pay: {n}',
  rideHow: 'Each race counts for the ride you raced on. Each level pays {n}.',
  weaponHow: 'The weapon in your hand at the finish gets all the knockdowns of that race. Each level pays {n}.',
  roads: 'Cup medals',
  m1: 'Top 3 in the cup',
  m2: 'Cup won',
  m3: 'Cup won with {n} falls at most in the last race',
  titles: 'Season titles',
  days: 'Days in a row',
  book: 'Open the book',
  up: 'Trophy room: level {n}',
  trophy: 'A new trophy on the shelf!',
  waits: 'Back pay is waiting in the trophy room',
};

export type TrophyKey = keyof typeof WORDS;
