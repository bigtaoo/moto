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
};

export type BoxKey = keyof typeof WORDS;
