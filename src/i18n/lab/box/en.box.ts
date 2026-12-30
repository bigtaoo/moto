// The test crates' words (src/i18n/lab.ts).

export const WORDS = {
  // G05
  what: 'Every crate holds three things. You keep one of them.',
  first: 'Open the crate that is waiting for you.',
  paper: 'Cardboard crate',
  iron: 'Iron crate',
  safe: 'Safe',
  pick: 'Keep one:',
  all: 'Keep all three',
  got: 'Yours now:',
  open: 'Open',
  next: 'Next crate ({n})',
  ready: 'Crates waiting: {n}',
  left: 'Races to the next crate: {n}',
  how: 'Where crates come from',
  byRaces: 'Every {n} races. Races outside the cup count for less.',
  byCup: 'A cup finished in the top 3',
  byTitle: 'A season title',
  mine: 'In use',
  soon: 'Next to unlock',
  // P12
  odds: 'Odds',
  oddsNow: 'These are your real odds right now. They change as you progress.',
  whose: 'Whose cards',
  pity: 'Within the next {n} cardboard crates, one is sure to have cards for {name}.',
  pitySure: 'Your next cardboard crate is sure to have cards for {name}.',
  quality: 'Gear quality',
  eachSlot: 'Each of the {n} slots: {p}',
  eachSet: 'Each of the {n} sets: {p}',
  // §3.3.273
  rideFit: 'Star {n} is on. Your ride takes hits better now.',
  armFit: 'Star {n} is on. It hits harder now.',
};

export type BoxKey = keyof typeof WORDS;
